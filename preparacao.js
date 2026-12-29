(function (root) {
  'use strict';

  const TAMANHO_PADRAO = 8;
  const MAXIMO_TENTATIVAS_SORTEIO = 50;
  const TAMANHO_MINIMO_NAVIO = 1;

  const DEFINICOES_PADRAO = Object.freeze([
    Object.freeze({ id: 'n1', nome: 'Couraçado Nexus', tamanho: 4 }),
    Object.freeze({ id: 'n2', nome: 'Cruzador Pulsar', tamanho: 3 }),
    Object.freeze({ id: 'n3', nome: 'Fragata Quasar', tamanho: 3 }),
    Object.freeze({ id: 'n4', nome: 'Drone Íon', tamanho: 2 })
  ]);

  const MOTIVO_OK = 'ok';
  const MOTIVO_FORA = 'fora_do_tabuleiro';
  const MOTIVO_SOBREPOSICAO = 'sobreposicao';
  const MOTIVO_SEM_SELECAO = 'sem_selecao';
  const MOTIVO_NAVE_INVALIDA = 'nave_invalida';

  /**
   * Sanitiza a lista de definições de naves recebida nas opções do modelo.
   * @param {*} lista Lista candidata de `{ id, nome, tamanho }`.
   * @returns {Array<{id: string, nome: string, tamanho: number}>} Definições válidas e únicas.
   */
  function normalizarDefinicoes(lista) {
    if (!Array.isArray(lista)) {
      return DEFINICOES_PADRAO.slice();
    }
    const vistas = new Set();
    const saida = [];
    lista.forEach(function (item) {
      if (!item || typeof item.id !== 'string' || !item.id || vistas.has(item.id)) {
        return;
      }
      if (!Number.isInteger(item.tamanho) || item.tamanho < TAMANHO_MINIMO_NAVIO) {
        return;
      }
      vistas.add(item.id);
      saida.push({
        id: item.id,
        nome: typeof item.nome === 'string' && item.nome ? item.nome : item.id,
        tamanho: item.tamanho
      });
    });
    return saida.length > 0 ? saida : DEFINICOES_PADRAO.slice();
  }

  /**
   * Cria uma chave textual única para uma célula.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {string} Chave da célula.
   */
  function chaveCelula(x, y) {
    return x + ',' + y;
  }

  /**
   * Cria um modelo puro e independente de posicionamento de frota (sem DOM).
   * @param {Object} [opcoes] Opções do modelo.
   * @param {number} [opcoes.tamanho] Dimensão do tabuleiro quadrado (padrão 8).
   * @param {Array<{id: string, nome: string, tamanho: number}>} [opcoes.definicoes] Naves da frota.
   * @returns {Object} Instância do modelo de preparação.
   */
  function criarModelo(opcoes) {
    const config = opcoes && typeof opcoes === 'object' ? opcoes : {};
    const tamanho = Number.isInteger(config.tamanho) && config.tamanho > 0
      ? config.tamanho
      : TAMANHO_PADRAO;
    const definicoes = normalizarDefinicoes(config.definicoes);
    const posicoes = new Map();
    let selecionadaId = definicoes.length > 0 ? definicoes[0].id : null;
    let horizontal = true;

    definicoes.forEach(function (definicao) {
      posicoes.set(definicao.id, null);
    });

    /**
     * Devolve a definição de uma nave pelo id.
     * @param {string} id Identificador da nave.
     * @returns {{id: string, nome: string, tamanho: number}|null} Definição ou null.
     */
    function buscarDefinicao(id) {
      for (let i = 0; i < definicoes.length; i += 1) {
        if (definicoes[i].id === id) {
          return definicoes[i];
        }
      }
      return null;
    }

    /**
     * Verifica se um ponto pertence ao tabuleiro.
     * @param {number} x Coluna.
     * @param {number} y Linha.
     * @returns {boolean} `true` quando está dentro do tabuleiro.
     */
    function dentroDoTabuleiro(x, y) {
      return Number.isInteger(x) && Number.isInteger(y) &&
        x >= 0 && x < tamanho && y >= 0 && y < tamanho;
    }

    /**
     * Lista as células de uma nave a partir da célula mais à esquerda/acima.
     * @param {number} x Coluna inicial.
     * @param {number} y Linha inicial.
     * @param {number} comprimento Quantidade de células da nave.
     * @param {boolean} ehHorizontal `true` para horizontal, `false` para vertical.
     * @returns {Array<{x: number, y: number}>} Células ocupadas (podem sair do tabuleiro).
     */
    function montarCelulas(x, y, comprimento, ehHorizontal) {
      const celulas = [];
      for (let i = 0; i < comprimento; i += 1) {
        celulas.push({
          x: ehHorizontal ? x + i : x,
          y: ehHorizontal ? y : y + i
        });
      }
      return celulas;
    }

    /**
     * Encontra a nave posicionada que cobre uma célula do tabuleiro.
     * @param {number} x Coluna.
     * @param {number} y Linha.
     * @returns {{id: string, x: number, y: number, horizontal: boolean}|null} Posição ou null.
     */
    function posicionadoEm(x, y) {
      if (!dentroDoTabuleiro(x, y)) {
        return null;
      }
      for (let i = 0; i < definicoes.length; i += 1) {
        const def = definicoes[i];
        const item = posicoes.get(def.id);
        if (!item) {
          continue;
        }
        const celulas = montarCelulas(item.x, item.y, def.tamanho, item.horizontal);
        for (let j = 0; j < celulas.length; j += 1) {
          if (celulas[j].x === x && celulas[j].y === y) {
            return item;
          }
        }
      }
      return null;
    }

    /**
     * Monta o mapa de células ocupadas pelas outras naves (ignorando um id).
     * @param {string|null} ignorarId Nave a excluir do mapa (ao mover uma nave já posicionada).
     * @returns {Map<string, string>} Mapa `chave da célula -> id da nave`.
     */
    function mapaOcupacao(ignorarId) {
      const ocupacao = new Map();
      definicoes.forEach(function (def) {
        if (def.id === ignorarId) {
          return;
        }
        const item = posicoes.get(def.id);
        if (!item) {
          return;
        }
        montarCelulas(item.x, item.y, def.tamanho, item.horizontal).forEach(function (celula) {
          ocupacao.set(chaveCelula(celula.x, celula.y), item.id);
        });
      });
      return ocupacao;
    }

    /**
     * Avalia uma posição candidata sem alterar o estado do modelo.
     * @param {string} id Id da nave avaliada.
     * @param {number} x Coluna inicial (célula mais à esquerda).
     * @param {number} y Linha inicial (célula mais acima).
     * @param {boolean} [orientacao] Orientação desejada (usa a atual se omitida).
     * @returns {{valida: boolean, motivo: string, celulas: Array}} Resultado da avaliação.
     */
    function avaliarPosicao(id, x, y, orientacao) {
      const def = buscarDefinicao(id);
      if (!def) {
        return { valida: false, motivo: MOTIVO_NAVE_INVALIDA, celulas: [] };
      }
      const ehHorizontal = typeof orientacao === 'boolean' ? orientacao : horizontal;
      if (!Number.isInteger(x) || !Number.isInteger(y)) {
        return { valida: false, motivo: MOTIVO_FORA, celulas: [] };
      }
      const ocupacao = mapaOcupacao(id);
      const bruto = montarCelulas(x, y, def.tamanho, ehHorizontal);
      let fora = false;
      let sobrepoe = false;
      const celulas = bruto.map(function (celula) {
        const dentro = dentroDoTabuleiro(celula.x, celula.y);
        const livre = dentro && !ocupacao.has(chaveCelula(celula.x, celula.y));
        if (!dentro) {
          fora = true;
        } else if (!livre) {
          sobrepoe = true;
        }
        return { x: celula.x, y: celula.y, dentro: dentro, livre: livre };
      });
      const valida = !fora && !sobrepoe;
      let motivo = MOTIVO_OK;
      if (fora) {
        motivo = MOTIVO_FORA;
      } else if (sobrepoe) {
        motivo = MOTIVO_SOBREPOSICAO;
      }
      return { valida: valida, motivo: motivo, celulas: celulas };
    }

    /**
     * Escolhe a próxima nave a posicionar (primeira ainda não posicionada).
     * @param {string} idRecemPosicionado Nave que acabou de ser posicionada.
     * @returns {void}
     */
    function avancarSelecao(idRecemPosicionado) {
      for (let i = 0; i < definicoes.length; i += 1) {
        if (posicoes.get(definicoes[i].id) === null) {
          selecionadaId = definicoes[i].id;
          return;
        }
      }
      selecionadaId = idRecemPosicionado;
    }

    /**
     * Lista todas as posições válidas para um comprimento dado no estado atual.
     * @param {number} comprimento Tamanho da nave em células.
     * @returns {Array<{x: number, y: number, horizontal: boolean}>} Posições livres.
     */
    function listarPosicoesValidas(comprimento) {
      const validas = [];
      const ocupacao = mapaOcupacao(null);
      const orientacoes = [true, false];
      for (let o = 0; o < orientacoes.length; o += 1) {
        const ehHorizontal = orientacoes[o];
        const largura = ehHorizontal ? comprimento : 1;
        const altura = ehHorizontal ? 1 : comprimento;
        for (let y = 0; y <= tamanho - altura; y += 1) {
          for (let x = 0; x <= tamanho - largura; x += 1) {
            const celulas = montarCelulas(x, y, comprimento, ehHorizontal);
            const cabe = celulas.every(function (celula) {
              return dentroDoTabuleiro(celula.x, celula.y) &&
                !ocupacao.has(chaveCelula(celula.x, celula.y));
            });
            if (cabe) {
              validas.push({ x: x, y: y, horizontal: ehHorizontal });
            }
          }
        }
      }
      return validas;
    }

    /**
     * Sorteia posições válidas para todas as naves, garantindo não sobrepor.
     * @param {function(): number} rnd Fonte aleatória em `[0, 1)`.
     * @returns {boolean} `true` se conseguiu posicionar todas as naves.
     */
    function tentarSortear(rnd) {
      for (let i = 0; i < definicoes.length; i += 1) {
        const def = definicoes[i];
        const candidatas = listarPosicoesValidas(def.tamanho);
        if (candidatas.length === 0) {
          return false;
        }
        const brutoIndice = Math.floor(rnd() * candidatas.length);
        const indice = Math.min(Math.max(brutoIndice, 0), candidatas.length - 1);
        const escolhida = candidatas[indice];
        posicoes.set(def.id, {
          id: def.id,
          x: escolhida.x,
          y: escolhida.y,
          horizontal: escolhida.horizontal
        });
      }
      return true;
    }

    /**
     * Devolve as definições das naves (cópia).
     * @returns {Array<{id: string, nome: string, tamanho: number}>} Naves da frota.
     */
    function obterDefinicoes() {
      return definicoes.map(function (def) {
        return { id: def.id, nome: def.nome, tamanho: def.tamanho };
      });
    }

    /**
     * Informa o id da nave atualmente selecionada.
     * @returns {string|null} Id selecionado ou null.
     */
    function obterSelecionada() {
      return selecionadaId;
    }

    /**
     * Seleciona uma nave pelo id para posicionamento posterior.
     * @param {string|null} id Id da nave, ou null para limpar a seleção.
     * @returns {boolean} `true` quando a seleção é válida e foi aplicada.
     */
    function selecionar(id) {
      if (id === null) {
        selecionadaId = null;
        return true;
      }
      if (!buscarDefinicao(id)) {
        return false;
      }
      selecionadaId = id;
      const item = posicoes.get(id);
      if (item) {
        horizontal = item.horizontal;
      }
      return true;
    }

    /**
     * Informa a orientação atual usada na prévia e no próximo posicionamento.
     * @returns {boolean} `true` quando horizontal.
     */
    function estaHorizontal() {
      return horizontal;
    }

    /**
     * Alterna a orientação da prévia entre horizontal e vertical.
     * @returns {boolean} Nova orientação (`true` = horizontal).
     */
    function girar() {
      horizontal = !horizontal;
      return horizontal;
    }

    /**
     * Verifica se uma nave cabe em uma posição sem sair do tabuleiro nem sobrepor outras.
     * @param {string} id Id da nave.
     * @param {number} x Coluna inicial (célula mais à esquerda).
     * @param {number} y Linha inicial (célula mais acima).
     * @param {boolean} [orientacao] Orientação desejada (usa a atual se omitida).
     * @returns {boolean} `true` quando o posicionamento é válido.
     */
    function podePosicionar(id, x, y, orientacao) {
      return avaliarPosicao(id, x, y, orientacao).valida;
    }

    /**
     * Calcula a pré-visualização da nave selecionada ancorada em `(x, y)`.
     * @param {number} x Coluna sob o cursor ou foco.
     * @param {number} y Linha sob o cursor ou foco.
     * @returns {Object} Dados da prévia com validade, motivo e células.
     */
    function preVisualizar(x, y) {
      const def = buscarDefinicao(selecionadaId);
      if (!def) {
        return {
          id: null,
          nome: null,
          tamanho: 0,
          x: x,
          y: y,
          horizontal: horizontal,
          valida: false,
          motivo: MOTIVO_SEM_SELECAO,
          celulas: []
        };
      }
      const avaliacao = avaliarPosicao(def.id, x, y, horizontal);
      return {
        id: def.id,
        nome: def.nome,
        tamanho: def.tamanho,
        x: x,
        y: y,
        horizontal: horizontal,
        valida: avaliacao.valida,
        motivo: avaliacao.motivo,
        celulas: avaliacao.celulas
      };
    }

    /**
     * Posiciona uma nave em uma coordenada inicial válida.
     * @param {string} id Id da nave.
     * @param {number} x Coluna inicial (célula mais à esquerda).
     * @param {number} y Linha inicial (célula mais acima).
     * @param {boolean} [orientacao] Orientação desejada (usa a atual se omitida).
     * @returns {boolean} `true` se posicionou; `false` se inválida (sem alterar o estado).
     */
    function posicionar(id, x, y, orientacao) {
      const avaliacao = avaliarPosicao(id, x, y, orientacao);
      if (!avaliacao.valida) {
        return false;
      }
      const ehHorizontal = typeof orientacao === 'boolean' ? orientacao : horizontal;
      horizontal = ehHorizontal;
      posicoes.set(id, { id: id, x: x, y: y, horizontal: ehHorizontal });
      avancarSelecao(id);
      return true;
    }

    /**
     * Recolhe uma nave posicionada, devolvendo-a para a lista de pendentes.
     * @param {string} id Id da nave a remover do tabuleiro.
     * @returns {boolean} `true` quando havia uma nave posicionada com esse id.
     */
    function remover(id) {
      if (!buscarDefinicao(id)) {
        return false;
      }
      const item = posicoes.get(id);
      if (item) {
        horizontal = item.horizontal;
      }
      posicoes.set(id, null);
      selecionadaId = id;
      return Boolean(item);
    }

    /**
     * Simula o clique em uma célula do tabuleiro: recolhe nave existente ou posiciona a selecionada.
     * @param {number} x Coluna clicada.
     * @param {number} y Linha clicada.
     * @returns {{ok: boolean, acao: string, id: string|null, motivo: string|null}} Resultado da ação.
     */
    function clicar(x, y) {
      if (!dentroDoTabuleiro(x, y)) {
        return { ok: false, acao: 'nenhuma', id: null, motivo: MOTIVO_FORA };
      }
      const ocupante = posicionadoEm(x, y);
      if (ocupante) {
        remover(ocupante.id);
        return { ok: true, acao: 'recolheu', id: ocupante.id, motivo: null };
      }
      if (!selecionadaId) {
        return { ok: false, acao: 'nenhuma', id: null, motivo: MOTIVO_SEM_SELECAO };
      }
      const idAlvo = selecionadaId;
      const avaliacao = avaliarPosicao(idAlvo, x, y, horizontal);
      if (!avaliacao.valida) {
        return { ok: false, acao: 'nenhuma', id: idAlvo, motivo: avaliacao.motivo };
      }
      posicionar(idAlvo, x, y, horizontal);
      return { ok: true, acao: 'posicionou', id: idAlvo, motivo: null };
    }

    /**
     * Informa o id da nave posicionada que ocupa uma célula.
     * @param {number} x Coluna.
     * @param {number} y Linha.
     * @returns {string|null} Id da nave ou null se a célula estiver livre.
     */
    function obterNaveEm(x, y) {
      const item = posicionadoEm(x, y);
      return item ? item.id : null;
    }

    /**
     * Devolve a posição atual de uma nave, se estiver posicionada.
     * @param {string} id Id da nave.
     * @returns {{id: string, x: number, y: number, horizontal: boolean}|null} Posição ou null.
     */
    function obterPosicao(id) {
      if (!buscarDefinicao(id)) {
        return null;
      }
      const item = posicoes.get(id);
      return item ? { id: item.id, x: item.x, y: item.y, horizontal: item.horizontal } : null;
    }

    /**
     * Informa se todas as naves da frota estão posicionadas.
     * @returns {boolean} `true` quando a frota está completa.
     */
    function estaCompleta() {
      if (definicoes.length === 0) {
        return false;
      }
      return definicoes.every(function (def) {
        return posicoes.get(def.id) !== null;
      });
    }

    /**
     * Devolve as posições das naves posicionadas no formato aceito por `novoJogo({ frota })`.
     * @returns {Array<{id: string, x: number, y: number, horizontal: boolean}>} Lista de posições.
     */
    function obterFrota() {
      const frota = [];
      definicoes.forEach(function (def) {
        const item = posicoes.get(def.id);
        if (item) {
          frota.push({ id: item.id, x: item.x, y: item.y, horizontal: item.horizontal });
        }
      });
      return frota;
    }

    /**
     * Prepara a frota para iniciar a partida.
     * @returns {Array<{id: string, x: number, y: number, horizontal: boolean}>|null} Frota completa ou null.
     */
    function iniciar() {
      return estaCompleta() ? obterFrota() : null;
    }

    /**
     * Recolhe todas as naves do tabuleiro e seleciona a primeira para reposicionar.
     * @returns {Object} Estado atualizado do modelo.
     */
    function limpar() {
      definicoes.forEach(function (def) {
        posicoes.set(def.id, null);
      });
      selecionadaId = definicoes.length > 0 ? definicoes[0].id : null;
      return obterEstado();
    }

    /**
     * Carrega uma frota completa externa somente se for inteiramente válida.
     * @param {Array<{id: string, x: number, y: number, horizontal: boolean}>} frota Posições candidatas.
     * @returns {boolean} `true` se carregou; `false` se inválida (sem alterar o estado).
     */
    function carregarFrota(frota) {
      if (!Array.isArray(frota) || frota.length !== definicoes.length || definicoes.length === 0) {
        return false;
      }
      const porId = new Map();
      for (let i = 0; i < frota.length; i += 1) {
        const item = frota[i];
        if (!item || typeof item.id !== 'string' || !buscarDefinicao(item.id) || porId.has(item.id)) {
          return false;
        }
        porId.set(item.id, item);
      }
      const ocupadas = new Set();
      for (let j = 0; j < definicoes.length; j += 1) {
        const def = definicoes[j];
        const item = porId.get(def.id);
        if (typeof item.horizontal !== 'boolean' || !Number.isInteger(item.x) || !Number.isInteger(item.y)) {
          return false;
        }
        const celulas = montarCelulas(item.x, item.y, def.tamanho, item.horizontal);
        for (let c = 0; c < celulas.length; c += 1) {
          const celula = celulas[c];
          const chave = chaveCelula(celula.x, celula.y);
          if (!dentroDoTabuleiro(celula.x, celula.y) || ocupadas.has(chave)) {
            return false;
          }
          ocupadas.add(chave);
        }
      }
      definicoes.forEach(function (def) {
        const item = porId.get(def.id);
        posicoes.set(def.id, { id: def.id, x: item.x, y: item.y, horizontal: item.horizontal });
      });
      horizontal = porId.get(definicoes[0].id).horizontal;
      selecionadaId = definicoes[0].id;
      return true;
    }

    /**
     * Sorteia uma frota completa e válida no tabuleiro.
     * @param {function(): number} [aleatorio] Fonte aleatória opcional (padrão `Math.random`).
     * @returns {Array<{id: string, x: number, y: number, horizontal: boolean}>} Frota sorteada.
     */
    function sortear(aleatorio) {
      const rnd = typeof aleatorio === 'function' ? aleatorio : Math.random;
      for (let tentativa = 0; tentativa < MAXIMO_TENTATIVAS_SORTEIO; tentativa += 1) {
        definicoes.forEach(function (def) {
          posicoes.set(def.id, null);
        });
        if (tentarSortear(rnd)) {
          break;
        }
      }
      if (selecionadaId === null && definicoes.length > 0) {
        selecionadaId = definicoes[0].id;
      }
      return obterFrota();
    }

    /**
     * Devolve um retrato imutável por cópia do estado atual do posicionamento.
     * @returns {Object} Estado completo do modelo de preparação.
     */
    function obterEstado() {
      let posicionadas = 0;
      const naves = definicoes.map(function (def) {
        const item = posicoes.get(def.id);
        if (item) {
          posicionadas += 1;
        }
        return {
          id: def.id,
          nome: def.nome,
          tamanho: def.tamanho,
          posicionada: Boolean(item),
          x: item ? item.x : null,
          y: item ? item.y : null,
          horizontal: item ? item.horizontal : null
        };
      });
      return {
        tamanho: tamanho,
        selecionadaId: selecionadaId,
        horizontal: horizontal,
        posicionadas: posicionadas,
        total: definicoes.length,
        completa: estaCompleta(),
        frota: obterFrota(),
        naves: naves
      };
    }

    return Object.freeze({
      obterDefinicoes: obterDefinicoes,
      obterSelecionada: obterSelecionada,
      selecionar: selecionar,
      estaHorizontal: estaHorizontal,
      girar: girar,
      podePosicionar: podePosicionar,
      preVisualizar: preVisualizar,
      posicionar: posicionar,
      remover: remover,
      recolher: remover,
      clicar: clicar,
      obterNaveEm: obterNaveEm,
      obterPosicao: obterPosicao,
      estaCompleta: estaCompleta,
      obterFrota: obterFrota,
      iniciar: iniciar,
      limpar: limpar,
      carregarFrota: carregarFrota,
      sortear: sortear,
      obterEstado: obterEstado
    });
  }

  const modeloPadrao = criarModelo();
  const exposto = {
    DEFINICOES: DEFINICOES_PADRAO,
    criar: criarModelo
  };

  Object.keys(modeloPadrao).forEach(function (nome) {
    exposto[nome] = modeloPadrao[nome];
  });

  root.GamePreparacao = Object.freeze(exposto);
})(typeof window !== 'undefined' ? window : globalThis);
