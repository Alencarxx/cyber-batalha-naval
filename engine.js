(function (root) {
  'use strict';

  const TAMANHO = 8;
  const PRIMEIRO_TURNO = 1;
  const MODULO_PARIDADE = 2;

  const DIFICULDADE_FACIL = 'facil';
  const DIFICULDADE_MEDIA = 'medio';
  const DIFICULDADE_DIFICIL = 'dificil';
  const DIFICULDADES = Object.freeze([DIFICULDADE_FACIL, DIFICULDADE_MEDIA, DIFICULDADE_DIFICIL]);
  const CHANCE_PERSEGUIR_FACIL = 0.5;
  /** Quanto cada acerto pendente coberto multiplica o peso de uma posição no nível difícil. */
  const PESO_POR_ACERTO = 20;

  const FASE_JOGANDO = 'jogando';
  const FASE_FIM = 'fim';

  const LADO_JOGADOR = 'jogador';
  const LADO_CPU = 'cpu';

  const CELULA_AGUA = 'agua';
  const CELULA_NAVE = 'nave';
  const CELULA_ERRO = 'erro';
  const CELULA_ACERTO = 'acerto';

  const MOTIVO_FORA_DO_TABULEIRO = 'fora_do_tabuleiro';
  const MOTIVO_REPETIDO = 'repetido';
  const MOTIVO_NAO_E_SUA_VEZ = 'nao_e_sua_vez';
  const MOTIVO_JOGO_ENCERRADO = 'jogo_encerrado';

  const DEFINICAO_NAVES = Object.freeze([
    Object.freeze({ id: 'n1', nome: 'Couraçado Nexus', tamanho: 4 }),
    Object.freeze({ id: 'n2', nome: 'Cruzador Pulsar', tamanho: 3 }),
    Object.freeze({ id: 'n3', nome: 'Fragata Quasar', tamanho: 3 }),
    Object.freeze({ id: 'n4', nome: 'Drone Íon', tamanho: 2 })
  ]);

  const DIRECOES = Object.freeze([
    Object.freeze({ dx: 0, dy: -1 }),
    Object.freeze({ dx: 1, dy: 0 }),
    Object.freeze({ dx: 0, dy: 1 }),
    Object.freeze({ dx: -1, dy: 0 })
  ]);

  let estado = null;
  let memoriaIA = null;
  let sortear = Math.random;

  /**
   * Escolhe um índice inteiro em [0, total) usando a função aleatória ativa.
   * @param {number} total Quantidade de opções disponíveis.
   * @returns {number} Índice sorteado.
   */
  function escolherIndice(total) {
    const valor = sortear();
    const indice = Math.floor(valor * total);
    if (indice < 0) {
      return 0;
    }
    if (indice >= total) {
      return total - 1;
    }
    return indice;
  }

  /**
   * Sorteia um elemento de uma lista não vazia.
   * @param {Array} lista Opções disponíveis.
   * @returns {*} Elemento sorteado.
   */
  function escolherAleatorio(lista) {
    return lista[escolherIndice(lista.length)];
  }

  /**
   * Cria uma matriz 8x8 preenchida com um valor inicial.
   * @param {*} valorInicial Valor repetido em todas as células.
   * @returns {Array<Array>} Matriz criada.
   */
  function criarMatriz(valorInicial) {
    const matriz = [];
    for (let y = 0; y < TAMANHO; y += 1) {
      const linha = [];
      for (let x = 0; x < TAMANHO; x += 1) {
        linha.push(valorInicial);
      }
      matriz.push(linha);
    }
    return matriz;
  }

  /**
   * Verifica se coordenadas estão dentro do tabuleiro.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {boolean} true quando a coordenada existe.
   */
  function dentroDoTabuleiro(x, y) {
    return x >= 0 && x < TAMANHO && y >= 0 && y < TAMANHO;
  }

  /**
   * Testa se uma nave cabe em uma posição sem sobrepor outras.
   * @param {Array<Array<string>>} tabuleiro Grade atual.
   * @param {number} x Coluna inicial.
   * @param {number} y Linha inicial.
   * @param {number} tamanho Comprimento da nave.
   * @param {boolean} horizontal Orientação da nave.
   * @returns {boolean} true quando o posicionamento é válido.
   */
  function posicaoValida(tabuleiro, x, y, tamanho, horizontal) {
    for (let i = 0; i < tamanho; i += 1) {
      const cx = horizontal ? x + i : x;
      const cy = horizontal ? y : y + i;
      if (!dentroDoTabuleiro(cx, cy) || tabuleiro[cy][cx] !== CELULA_AGUA) {
        return false;
      }
    }
    return true;
  }

  /**
   * Lista todas as posições válidas para uma nave no tabuleiro.
   * @param {Array<Array<string>>} tabuleiro Grade atual.
   * @param {number} tamanho Comprimento da nave.
   * @returns {Array<{x: number, y: number, horizontal: boolean}>} Posições válidas.
   */
  function listarPosicoesValidas(tabuleiro, tamanho) {
    const posicoes = [];
    const orientacoes = [true, false];
    for (let o = 0; o < orientacoes.length; o += 1) {
      const horizontal = orientacoes[o];
      const largura = horizontal ? tamanho : 1;
      const altura = horizontal ? 1 : tamanho;
      for (let y = 0; y <= TAMANHO - altura; y += 1) {
        for (let x = 0; x <= TAMANHO - largura; x += 1) {
          if (posicaoValida(tabuleiro, x, y, tamanho, horizontal)) {
            posicoes.push({ x: x, y: y, horizontal: horizontal });
          }
        }
      }
    }
    return posicoes;
  }

  /**
   * Posiciona uma nave sorteando uma posição válida e marca suas células.
   * @param {Array<Array<string>>} tabuleiro Grade do lado.
   * @param {{id: string, nome: string, tamanho: number}} definicao Dados da nave.
   * @returns {Object} Nave criada.
   */
  function posicionarNave(tabuleiro, definicao) {
    const posicoes = listarPosicoesValidas(tabuleiro, definicao.tamanho);
    if (posicoes.length === 0) {
      throw new Error('Não há posição válida para a nave ' + definicao.id);
    }
    return ocuparPosicao(tabuleiro, definicao, posicoes[escolherIndice(posicoes.length)]);
  }

  /**
   * Posiciona uma nave no local escolhido pelo jogador, validando o pedido.
   * @param {Array<Array<string>>} tabuleiro Grade do lado.
   * @param {{id: string, nome: string, tamanho: number}} definicao Dados da nave.
   * @param {Array<{id: string, x: number, y: number, horizontal: boolean}>} frota Posições pedidas.
   * @returns {Object} Nave criada.
   */
  function posicionarNaveEscolhida(tabuleiro, definicao, frota) {
    const pedido = frota.find(function (item) {
      return Boolean(item) && item.id === definicao.id;
    });
    const valido = Boolean(pedido) &&
      Number.isInteger(pedido.x) &&
      Number.isInteger(pedido.y) &&
      typeof pedido.horizontal === 'boolean' &&
      posicaoValida(tabuleiro, pedido.x, pedido.y, definicao.tamanho, pedido.horizontal);
    if (!valido) {
      throw new Error('Posição inválida para a nave ' + definicao.id);
    }
    return ocuparPosicao(tabuleiro, definicao, pedido);
  }

  /**
   * Marca as células de uma posição já validada e devolve a nave.
   * @param {Array<Array<string>>} tabuleiro Grade do lado.
   * @param {{id: string, nome: string, tamanho: number}} definicao Dados da nave.
   * @param {{x: number, y: number, horizontal: boolean}} escolhida Posição inicial e orientação.
   * @returns {Object} Nave criada.
   */
  function ocuparPosicao(tabuleiro, definicao, escolhida) {
    const celulas = [];
    for (let i = 0; i < definicao.tamanho; i += 1) {
      const x = escolhida.horizontal ? escolhida.x + i : escolhida.x;
      const y = escolhida.horizontal ? escolhida.y : escolhida.y + i;
      tabuleiro[y][x] = CELULA_NAVE;
      celulas.push({ x: x, y: y });
    }
    return {
      id: definicao.id,
      nome: definicao.nome,
      tamanho: definicao.tamanho,
      celulas: celulas,
      acertos: 0,
      afundada: false
    };
  }

  /**
   * Monta um lado com tabuleiro vazio e frota posicionada.
   * @param {Array<Object>} [frota] Posições escolhidas; sem elas, o sorteio decide.
   * @returns {{tabuleiro: Array<Array<string>>, naves: Array<Object>, navesRestantes: number}} Lado criado.
   */
  function criarLado(frota) {
    const tabuleiro = criarMatriz(CELULA_AGUA);
    const naves = DEFINICAO_NAVES.map(function (definicao) {
      return frota
        ? posicionarNaveEscolhida(tabuleiro, definicao, frota)
        : posicionarNave(tabuleiro, definicao);
    });
    return {
      tabuleiro: tabuleiro,
      naves: naves,
      navesRestantes: naves.length
    };
  }

  /**
   * Cria uma cópia profunda de uma nave.
   * @param {Object} nave Nave original.
   * @returns {Object} Cópia da nave.
   */
  function copiarNave(nave) {
    return {
      id: nave.id,
      nome: nave.nome,
      tamanho: nave.tamanho,
      celulas: nave.celulas.map(function (celula) {
        return { x: celula.x, y: celula.y };
      }),
      acertos: nave.acertos,
      afundada: nave.afundada
    };
  }

  /**
   * Cria uma cópia profunda de um lado.
   * @param {Object} lado Lado original.
   * @returns {Object} Cópia do lado.
   */
  function copiarLado(lado) {
    return {
      tabuleiro: lado.tabuleiro.map(function (linha) {
        return linha.slice();
      }),
      naves: lado.naves.map(copiarNave),
      navesRestantes: lado.navesRestantes
    };
  }

  /**
   * Cria uma cópia profunda do estado atual da partida.
   * @returns {Object} Estado independente do jogo.
   */
  function copiarEstado() {
    return {
      tamanho: estado.tamanho,
      fase: estado.fase,
      vencedor: estado.vencedor,
      vezDe: estado.vezDe,
      turno: estado.turno,
      dificuldade: estado.dificuldade,
      jogador: copiarLado(estado.jogador),
      cpu: copiarLado(estado.cpu)
    };
  }

  /**
   * Inicia uma nova partida.
   * @param {Object} [opcoes] Opções da partida.
   * @param {function(): number} [opcoes.random] Fonte aleatória própria.
   * @param {'facil'|'medio'|'dificil'} [opcoes.dificuldade] Nível da IA (padrão `medio`).
   * @param {Array<{id: string, x: number, y: number, horizontal: boolean}>} [opcoes.frota]
   *   Posições das naves do jogador. Uma frota inválida lança erro e mantém a partida atual.
   * @returns {Object} Estado inicial da partida.
   */
  function novoJogo(opcoes) {
    const configuracao = opcoes || {};
    const dificuldade = DIFICULDADES.indexOf(configuracao.dificuldade) >= 0
      ? configuracao.dificuldade
      : DIFICULDADE_MEDIA;
    const sorteioAnterior = sortear;
    if (typeof configuracao.random === 'function') {
      sortear = configuracao.random;
    } else {
      sortear = Math.random;
    }
    let jogador;
    let cpu;
    try {
      jogador = criarLado(Array.isArray(configuracao.frota) ? configuracao.frota : null);
      cpu = criarLado();
    } catch (erro) {
      sortear = sorteioAnterior;
      throw erro;
    }
    memoriaIA = {
      tiros: criarMatriz(null),
      afundadas: criarMatriz(false),
      tamanhosRestantes: DEFINICAO_NAVES.map(function (definicao) {
        return definicao.tamanho;
      })
    };
    estado = {
      tamanho: TAMANHO,
      fase: FASE_JOGANDO,
      vencedor: null,
      vezDe: LADO_JOGADOR,
      turno: PRIMEIRO_TURNO,
      dificuldade: dificuldade,
      jogador: jogador,
      cpu: cpu
    };
    return copiarEstado();
  }

  /**
   * Devolve uma cópia profunda do estado atual do jogo.
   * @returns {Object} Estado atual da partida.
   */
  function obterEstado() {
    return copiarEstado();
  }

  /**
   * Cria um resultado de recusa de tiro.
   * @param {string} motivo Motivo da recusa.
   * @returns {{ok: boolean, motivo: string}} Resultado de recusa.
   */
  function criarRecusa(motivo) {
    return { ok: false, motivo: motivo };
  }

  /**
   * Cria um resultado de tiro bem-sucedido.
   * @param {number} x Coluna do tiro.
   * @param {number} y Linha do tiro.
   * @param {{acerto: boolean, afundou: Object|null}} dados Efeito do tiro.
   * @param {string|null} vencedor Vencedor da partida, se houve.
   * @returns {Object} Resultado do tiro.
   */
  function criarResultadoSucesso(x, y, dados, vencedor) {
    return {
      ok: true,
      x: x,
      y: y,
      acerto: dados.acerto,
      afundou: dados.afundou ? copiarNave(dados.afundou) : null,
      fim: vencedor !== null,
      vencedor: vencedor
    };
  }

  /**
   * Encerra a partida declarando o vencedor.
   * @param {string} vencedor Lado vencedor.
   */
  function encerrarPartida(vencedor) {
    estado.fase = FASE_FIM;
    estado.vencedor = vencedor;
    estado.vezDe = null;
  }

  /**
   * Procura a nave que ocupa uma célula do lado.
   * @param {Object} lado Lado atingido.
   * @param {number} x Coluna do tiro.
   * @param {number} y Linha do tiro.
   * @returns {Object|null} Nave encontrada.
   */
  function encontrarNave(lado, x, y) {
    for (let i = 0; i < lado.naves.length; i += 1) {
      const nave = lado.naves[i];
      for (let j = 0; j < nave.celulas.length; j += 1) {
        const celula = nave.celulas[j];
        if (celula.x === x && celula.y === y) {
          return nave;
        }
      }
    }
    return null;
  }

  /**
   * Aplica um tiro a um lado, atualizando tabuleiro, nave e frota.
   * @param {Object} lado Lado atingido.
   * @param {number} x Coluna do tiro.
   * @param {number} y Linha do tiro.
   * @returns {{acerto: boolean, afundou: Object|null}} Efeito do tiro.
   */
  function disparar(lado, x, y) {
    if (lado.tabuleiro[y][x] !== CELULA_NAVE) {
      lado.tabuleiro[y][x] = CELULA_ERRO;
      return { acerto: false, afundou: null };
    }
    lado.tabuleiro[y][x] = CELULA_ACERTO;
    const nave = encontrarNave(lado, x, y);
    nave.acertos += 1;
    if (nave.acertos < nave.tamanho) {
      return { acerto: true, afundou: null };
    }
    nave.afundada = true;
    lado.navesRestantes -= 1;
    return { acerto: true, afundou: nave };
  }

  /**
   * Valida um tiro do jogador seguindo a precedência do contrato.
   * @param {number} x Coluna do tiro.
   * @param {number} y Linha do tiro.
   * @returns {{ok: boolean, motivo: string}|null} Recusa ou null se válido.
   */
  function validarTiroJogador(x, y) {
    if (estado.fase === FASE_FIM) {
      return criarRecusa(MOTIVO_JOGO_ENCERRADO);
    }
    if (estado.vezDe !== LADO_JOGADOR) {
      return criarRecusa(MOTIVO_NAO_E_SUA_VEZ);
    }
    if (!Number.isInteger(x) || !Number.isInteger(y) || !dentroDoTabuleiro(x, y)) {
      return criarRecusa(MOTIVO_FORA_DO_TABULEIRO);
    }
    const celula = estado.cpu.tabuleiro[y][x];
    if (celula === CELULA_ERRO || celula === CELULA_ACERTO) {
      return criarRecusa(MOTIVO_REPETIDO);
    }
    return null;
  }

  /**
   * Executa o tiro do jogador contra a frota da CPU.
   * @param {number} x Coluna do tiro, de 0 a 7.
   * @param {number} y Linha do tiro, de 0 a 7.
   * @returns {Object} Resultado do tiro ou motivo da recusa.
   */
  function atirarJogador(x, y) {
    const recusa = validarTiroJogador(x, y);
    if (recusa) {
      return recusa;
    }
    const dados = disparar(estado.cpu, x, y);
    if (estado.cpu.navesRestantes === 0) {
      encerrarPartida(LADO_JOGADOR);
      return criarResultadoSucesso(x, y, dados, LADO_JOGADOR);
    }
    estado.vezDe = LADO_CPU;
    return criarResultadoSucesso(x, y, dados, null);
  }

  /**
   * Monta uma chave textual para uma célula.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {string} Chave única da célula.
   */
  function chaveCelula(x, y) {
    return x + ',' + y;
  }

  /**
   * Verifica se a IA ainda não atirou em uma célula válida.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {boolean} true quando o tiro é inédito e está no tabuleiro.
   */
  function celulaNaoAtiradaPelaIA(x, y) {
    return dentroDoTabuleiro(x, y) && memoriaIA.tiros[y][x] === null;
  }

  /**
   * Lista os acertos da IA que ainda não pertencem a navios afundados.
   * @returns {Array<{x: number, y: number}>} Acertos pendentes.
   */
  function listarAcertosPendentes() {
    const pendentes = [];
    for (let y = 0; y < TAMANHO; y += 1) {
      for (let x = 0; x < TAMANHO; x += 1) {
        if (memoriaIA.tiros[y][x] === CELULA_ACERTO && !memoriaIA.afundadas[y][x]) {
          pendentes.push({ x: x, y: y });
        }
      }
    }
    return pendentes;
  }

  /**
   * Cria um conjunto de chaves com os acertos pendentes.
   * @param {Array<{x: number, y: number}>} pendentes Acertos pendentes.
   * @returns {Set<string>} Conjunto de chaves.
   */
  function criarConjuntoPendentes(pendentes) {
    const conjunto = new Set();
    for (let i = 0; i < pendentes.length; i += 1) {
      conjunto.add(chaveCelula(pendentes[i].x, pendentes[i].y));
    }
    return conjunto;
  }

  /**
   * Coleta as extremidades livres de sequências contíguas de acertos.
   * @param {Array<{x: number, y: number}>} pendentes Acertos pendentes.
   * @param {Set<string>} conjunto Conjunto dos acertos pendentes.
   * @returns {Array<{x: number, y: number}>} Candidatos para seguir a linha.
   */
  function coletarExtensoesDeLinha(pendentes, conjunto) {
    const candidatos = [];
    const vistos = new Set();
    const adicionar = function (x, y) {
      if (!celulaNaoAtiradaPelaIA(x, y)) {
        return;
      }
      const chave = chaveCelula(x, y);
      if (!vistos.has(chave)) {
        vistos.add(chave);
        candidatos.push({ x: x, y: y });
      }
    };
    for (let i = 0; i < pendentes.length; i += 1) {
      const p = pendentes[i];
      if (!conjunto.has(chaveCelula(p.x - 1, p.y))) {
        let fimX = p.x;
        while (conjunto.has(chaveCelula(fimX + 1, p.y))) {
          fimX += 1;
        }
        if (fimX > p.x) {
          adicionar(p.x - 1, p.y);
          adicionar(fimX + 1, p.y);
        }
      }
      if (!conjunto.has(chaveCelula(p.x, p.y - 1))) {
        let fimY = p.y;
        while (conjunto.has(chaveCelula(p.x, fimY + 1))) {
          fimY += 1;
        }
        if (fimY > p.y) {
          adicionar(p.x, p.y - 1);
          adicionar(p.x, fimY + 1);
        }
      }
    }
    return candidatos;
  }

  /**
   * Conta quantos acertos pendentes fazem fronteira com uma célula.
   * @param {number} x Coluna da célula.
   * @param {number} y Linha da célula.
   * @param {Set<string>} conjunto Conjunto dos acertos pendentes.
   * @returns {number} Quantidade de vizinhos pendentes.
   */
  function contarVizinhosPendentes(x, y, conjunto) {
    let total = 0;
    for (let i = 0; i < DIRECOES.length; i += 1) {
      const direcao = DIRECOES[i];
      if (conjunto.has(chaveCelula(x + direcao.dx, y + direcao.dy))) {
        total += 1;
      }
    }
    return total;
  }

  /**
   * Coleta vizinhos livres dos acertos pendentes, com pontuação de contato.
   * @param {Array<{x: number, y: number}>} pendentes Acertos pendentes.
   * @param {Set<string>} conjunto Conjunto dos acertos pendentes.
   * @returns {Array<{x: number, y: number, pontuacao: number}>} Vizinhos candidatos.
   */
  function coletarVizinhosPendentes(pendentes, conjunto) {
    const candidatos = new Map();
    for (let i = 0; i < pendentes.length; i += 1) {
      const p = pendentes[i];
      for (let j = 0; j < DIRECOES.length; j += 1) {
        const direcao = DIRECOES[j];
        const x = p.x + direcao.dx;
        const y = p.y + direcao.dy;
        if (!celulaNaoAtiradaPelaIA(x, y)) {
          continue;
        }
        const chave = chaveCelula(x, y);
        if (!candidatos.has(chave)) {
          candidatos.set(chave, {
            x: x,
            y: y,
            pontuacao: contarVizinhosPendentes(x, y, conjunto)
          });
        }
      }
    }
    return Array.from(candidatos.values());
  }

  /**
   * Escolhe aleatoriamente entre os vizinhos de maior pontuação.
   * @param {Array<{x: number, y: number, pontuacao: number}>} candidatos Vizinhos candidatos.
   * @returns {{x: number, y: number}|null} Vizinho escolhido.
   */
  function escolherMelhorVizinho(candidatos) {
    if (candidatos.length === 0) {
      return null;
    }
    let melhorPontuacao = candidatos[0].pontuacao;
    for (let i = 1; i < candidatos.length; i += 1) {
      if (candidatos[i].pontuacao > melhorPontuacao) {
        melhorPontuacao = candidatos[i].pontuacao;
      }
    }
    const melhores = candidatos.filter(function (candidato) {
      return candidato.pontuacao === melhorPontuacao;
    });
    const escolhido = escolherAleatorio(melhores);
    return { x: escolhido.x, y: escolhido.y };
  }

  /**
   * Escolhe um alvo de caça usando paridade, com queda para células restantes.
   * @returns {{x: number, y: number}|null} Célula escolhida.
   */
  function escolherAlvoCaca() {
    const pares = [];
    const restantes = [];
    for (let y = 0; y < TAMANHO; y += 1) {
      for (let x = 0; x < TAMANHO; x += 1) {
        if (memoriaIA.tiros[y][x] !== null) {
          continue;
        }
        const celula = { x: x, y: y };
        restantes.push(celula);
        if ((x + y) % MODULO_PARIDADE === 0) {
          pares.push(celula);
        }
      }
    }
    if (pares.length > 0) {
      return escolherAleatorio(pares);
    }
    if (restantes.length > 0) {
      return escolherAleatorio(restantes);
    }
    return null;
  }

  /**
   * Persegue um navio atingido: primeiro segue a linha, depois testa os vizinhos.
   * @param {Array<{x: number, y: number}>} pendentes Acertos pendentes.
   * @returns {{x: number, y: number}|null} Alvo da perseguição, se houver.
   */
  function escolherAlvoPerseguicao(pendentes) {
    if (pendentes.length === 0) {
      return null;
    }
    const conjunto = criarConjuntoPendentes(pendentes);
    const extensoes = coletarExtensoesDeLinha(pendentes, conjunto);
    if (extensoes.length > 0) {
      return escolherAleatorio(extensoes);
    }
    return escolherMelhorVizinho(coletarVizinhosPendentes(pendentes, conjunto));
  }

  /**
   * Lista as células em que a IA ainda não atirou.
   * @returns {Array<{x: number, y: number}>} Células livres.
   */
  function listarCelulasLivres() {
    const livres = [];
    for (let y = 0; y < TAMANHO; y += 1) {
      for (let x = 0; x < TAMANHO; x += 1) {
        if (memoriaIA.tiros[y][x] === null) {
          livres.push({ x: x, y: y });
        }
      }
    }
    return livres;
  }

  /**
   * Nível fácil: tiros ao acaso, perseguindo um acerto só de vez em quando.
   * @returns {{x: number, y: number}|null} Alvo escolhido.
   */
  function escolherAlvoFacil() {
    const pendentes = listarAcertosPendentes();
    if (pendentes.length > 0 && sortear() < CHANCE_PERSEGUIR_FACIL) {
      const perseguido = escolherAlvoPerseguicao(pendentes);
      if (perseguido) {
        return perseguido;
      }
    }
    const livres = listarCelulasLivres();
    return livres.length > 0 ? escolherAleatorio(livres) : null;
  }

  /**
   * Soma ao mapa de densidade uma posição possível de navio, se compatível com os tiros.
   * @param {Array<Array<number>>} densidade Mapa acumulado.
   * @param {{x: number, y: number, horizontal: boolean}} inicio Posição testada.
   * @param {number} tamanho Comprimento do navio.
   */
  function acumularPosicao(densidade, inicio, tamanho) {
    const livres = [];
    let peso = 1;
    for (let i = 0; i < tamanho; i += 1) {
      const x = inicio.horizontal ? inicio.x + i : inicio.x;
      const y = inicio.horizontal ? inicio.y : inicio.y + i;
      if (!dentroDoTabuleiro(x, y) || memoriaIA.afundadas[y][x] ||
          memoriaIA.tiros[y][x] === CELULA_ERRO) {
        return;
      }
      if (memoriaIA.tiros[y][x] === CELULA_ACERTO) {
        peso *= PESO_POR_ACERTO;
      } else {
        livres.push({ x: x, y: y });
      }
    }
    livres.forEach(function (celula) {
      densidade[celula.y][celula.x] += peso;
    });
  }

  /**
   * Nível difícil: atira na célula coberta pelo maior número de posições ainda possíveis.
   * @returns {{x: number, y: number}|null} Alvo escolhido.
   */
  function escolherAlvoDificil() {
    const densidade = criarMatriz(0);
    memoriaIA.tamanhosRestantes.forEach(function (tamanho) {
      for (let y = 0; y < TAMANHO; y += 1) {
        for (let x = 0; x < TAMANHO; x += 1) {
          acumularPosicao(densidade, { x: x, y: y, horizontal: true }, tamanho);
          acumularPosicao(densidade, { x: x, y: y, horizontal: false }, tamanho);
        }
      }
    });
    let melhores = [];
    let maior = 0;
    listarCelulasLivres().forEach(function (celula) {
      const valor = densidade[celula.y][celula.x];
      if (valor > maior) {
        maior = valor;
        melhores = [celula];
      } else if (valor === maior) {
        melhores.push(celula);
      }
    });
    return melhores.length > 0 ? escolherAleatorio(melhores) : null;
  }

  /**
   * Nível médio: persegue acertos e caça com padrão de paridade.
   * @returns {{x: number, y: number}|null} Alvo escolhido.
   */
  function escolherAlvoMedio() {
    return escolherAlvoPerseguicao(listarAcertosPendentes()) || escolherAlvoCaca();
  }

  const ESTRATEGIAS = Object.freeze({
    facil: escolherAlvoFacil,
    medio: escolherAlvoMedio,
    dificil: escolherAlvoDificil
  });

  /**
   * Decide o próximo tiro da CPU apenas com seu histórico e afundamentos.
   * @returns {{x: number, y: number}} Alvo escolhido.
   */
  function escolherAlvoIA() {
    const alvoCaca = ESTRATEGIAS[estado.dificuldade]();
    if (!alvoCaca) {
      throw new Error('Não há célula disponível para a IA');
    }
    return alvoCaca;
  }

  /**
   * Registra o resultado de um tiro da IA em sua memória.
   * @param {{x: number, y: number}} alvo Célula atingida.
   * @param {{acerto: boolean, afundou: Object|null}} dados Efeito do tiro.
   */
  function registrarTiroIA(alvo, dados) {
    memoriaIA.tiros[alvo.y][alvo.x] = dados.acerto ? CELULA_ACERTO : CELULA_ERRO;
    if (!dados.afundou) {
      return;
    }
    const indice = memoriaIA.tamanhosRestantes.indexOf(dados.afundou.tamanho);
    memoriaIA.tamanhosRestantes.splice(indice, 1);
    for (let i = 0; i < dados.afundou.celulas.length; i += 1) {
      const celula = dados.afundou.celulas[i];
      memoriaIA.afundadas[celula.y][celula.x] = true;
    }
  }

  /**
   * Executa o tiro da CPU contra a frota do jogador.
   * @returns {Object} Resultado do tiro ou motivo da recusa.
   */
  function turnoIA() {
    if (estado.fase === FASE_FIM) {
      return criarRecusa(MOTIVO_JOGO_ENCERRADO);
    }
    if (estado.vezDe !== LADO_CPU) {
      return criarRecusa(MOTIVO_NAO_E_SUA_VEZ);
    }
    const alvo = escolherAlvoIA();
    const dados = disparar(estado.jogador, alvo.x, alvo.y);
    registrarTiroIA(alvo, dados);
    estado.turno += 1;
    if (estado.jogador.navesRestantes === 0) {
      encerrarPartida(LADO_CPU);
      return criarResultadoSucesso(alvo.x, alvo.y, dados, LADO_CPU);
    }
    estado.vezDe = LADO_JOGADOR;
    return criarResultadoSucesso(alvo.x, alvo.y, dados, null);
  }

  novoJogo();

  root.GameEngine = Object.freeze({
    novoJogo: novoJogo,
    atirarJogador: atirarJogador,
    turnoIA: turnoIA,
    obterEstado: obterEstado
  });
})(typeof window !== 'undefined' ? window : globalThis);
