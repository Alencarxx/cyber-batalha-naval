'use strict';

(function () {
  const TAMANHO_TABULEIRO = 8;
  const TOTAL_NAVES = 4;
  const TOTAL_CELULAS_NAVES = 12;
  const TOTAL_CELULAS = TAMANHO_TABULEIRO * TAMANHO_TABULEIRO;
  const CELULAS_AGUA = TOTAL_CELULAS - TOTAL_CELULAS_NAVES;
  const SEMENTE_PADRAO = 2026;
  const MULTIPLICADOR_LCG = 1664525;
  const INCREMENTO_LCG = 1013904223;
  const MODULO_LCG = 4294967296;
  const PARTIDAS_PLACEMENT = 100;
  const RODADAS_DETERMINISTICAS = 4;
  const MINIMO_TURNOS_IA = 10;
  const MAX_TENTATIVAS_RANDOM_IA = CELULAS_AGUA;
  const FROTA_ESPERADA = Object.freeze([
    Object.freeze({ id: 'n1', nome: 'Couraçado Nexus', tamanho: 4 }),
    Object.freeze({ id: 'n2', nome: 'Cruzador Pulsar', tamanho: 3 }),
    Object.freeze({ id: 'n3', nome: 'Fragata Quasar', tamanho: 3 }),
    Object.freeze({ id: 'n4', nome: 'Drone Íon', tamanho: 2 })
  ]);

  const PARTIDAS_DIFICULDADE = 200;
  const FROTA_MANUAL = Object.freeze(FROTA_ESPERADA.map(function (nave, indice) {
    return Object.freeze({ id: nave.id, x: 0, y: indice * 2, horizontal: true });
  }));

  let erroCarregamento = null;

  /**
   * Carrega o GameEngine já incluído no navegador ou via require no Node.
   * @returns {object|null} Motor carregado ou null quando indisponível.
   */
  function carregarEngine() {
    try {
      if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
        const exportado = require('./engine.js');
        if (exportado && typeof exportado.novoJogo === 'function') {
          return exportado;
        }
      }
    } catch (erro) {
      erroCarregamento = erro;
    }

    if (typeof globalThis !== 'undefined' && globalThis.GameEngine) {
      return globalThis.GameEngine;
    }
    if (typeof window !== 'undefined' && window.GameEngine) {
      return window.GameEngine;
    }
    if (!erroCarregamento) {
      erroCarregamento = new Error('GameEngine não foi carregado');
    }
    return null;
  }

  const engine = carregarEngine();

  /**
   * Garante que o motor está disponível para o teste em execução.
   * @returns {object} Motor carregado.
   */
  function exigirEngine() {
    if (!engine) {
      throw new Error(erroCarregamento ? erroCarregamento.message : 'GameEngine não foi carregado');
    }
    return engine;
  }

  /**
   * Cria um gerador pseudoaleatório determinístico com valores em [0, 1).
   * @param {number} semente Semente inteira do gerador.
   * @returns {function(): number} Função geradora determinística.
   */
  function criarGerador(semente) {
    let estado = semente >>> 0;
    return function gerar() {
      estado = (estado * MULTIPLICADOR_LCG + INCREMENTO_LCG) >>> 0;
      return estado / MODULO_LCG;
    };
  }

  /**
   * Inicia uma nova partida determinística e devolve o estado atual.
   * @param {object} motor Instância do GameEngine.
   * @param {number} semente Semente do gerador.
   * @returns {object} Cópia do estado inicial.
   */
  function iniciarPartida(motor, semente) {
    const sementeUsada = typeof semente === 'number' ? semente : SEMENTE_PADRAO;
    motor.novoJogo({ random: criarGerador(sementeUsada) });
    return motor.obterEstado();
  }

  /**
   * Formata um valor para mensagens de falha legíveis.
   * @param {*} valor Valor a formatar.
   * @returns {string} Representação textual do valor.
   */
  function formatarValor(valor) {
    if (typeof valor === 'string') {
      return '\'' + valor + '\'';
    }
    if (typeof valor === 'undefined') {
      return 'undefined';
    }
    try {
      return JSON.stringify(valor);
    } catch (erro) {
      return String(valor);
    }
  }

  /**
   * Compara dois valores de estrutura JSON recursivamente.
   * @param {*} real Valor recebido.
   * @param {*} esperado Valor esperado.
   * @returns {boolean} true quando as estruturas são iguais.
   */
  function saoIguais(real, esperado) {
    if (Object.is(real, esperado)) {
      return true;
    }
    if (typeof real !== 'object' || typeof esperado !== 'object' || real === null || esperado === null) {
      return false;
    }
    if (Array.isArray(real) !== Array.isArray(esperado)) {
      return false;
    }
    const chavesReal = Object.keys(real);
    const chavesEsperado = Object.keys(esperado);
    if (chavesReal.length !== chavesEsperado.length) {
      return false;
    }
    for (let i = 0; i < chavesReal.length; i += 1) {
      const chave = chavesReal[i];
      if (!Object.prototype.hasOwnProperty.call(esperado, chave)) {
        return false;
      }
      if (!saoIguais(real[chave], esperado[chave])) {
        return false;
      }
    }
    return true;
  }

  /**
   * Lança erro quando a condição não é verdadeira.
   * @param {boolean} condicao Condição verificada.
   * @param {string} mensagem Mensagem de falha.
   */
  function afirmar(condicao, mensagem) {
    if (!condicao) {
      throw new Error(mensagem);
    }
  }

  /**
   * Lança erro quando os valores não são estritamente iguais.
   * @param {*} real Valor recebido.
   * @param {*} esperado Valor esperado.
   * @param {string} mensagem Mensagem de falha.
   */
  function afirmarIgual(real, esperado, mensagem) {
    if (!Object.is(real, esperado)) {
      throw new Error(mensagem + ' (esperado ' + formatarValor(esperado) + ', recebido ' + formatarValor(real) + ')');
    }
  }

  /**
   * Lança erro quando as estruturas não são profundamente iguais.
   * @param {*} real Valor recebido.
   * @param {*} esperado Valor esperado.
   * @param {string} mensagem Mensagem de falha.
   */
  function afirmarIgualProfundo(real, esperado, mensagem) {
    if (!saoIguais(real, esperado)) {
      throw new Error(mensagem);
    }
  }

  /**
   * Clona dados simples por serialização JSON.
   * @param {*} valor Valor a clonar.
   * @returns {*} Cópia profunda do valor.
   */
  function clonar(valor) {
    return JSON.parse(JSON.stringify(valor));
  }

  /**
   * Tenta alterar uma propriedade sem falhar caso o objeto esteja congelado.
   * @param {object} alvo Objeto alvo.
   * @param {string|number} chave Propriedade a alterar.
   * @param {*} valor Novo valor.
   */
  function tentarAlterar(alvo, chave, valor) {
    if (alvo === null || (typeof alvo !== 'object' && typeof alvo !== 'function')) {
      return;
    }
    if (typeof Reflect !== 'undefined' && typeof Reflect.set === 'function') {
      Reflect.set(alvo, chave, valor);
      return;
    }
    try {
      alvo[chave] = valor;
    } catch (erro) {
      // Objetos congelados simplesmente ignoram a tentativa de alteração.
    }
  }

  const testes = [];

  /**
   * Registra um teste para execução posterior.
   * @param {string} nome Nome do teste.
   * @param {function(): void} funcao Corpo do teste.
   */
  function teste(nome, funcao) {
    testes.push({ nome: nome, funcao: funcao });
  }

  /**
   * Converte coordenadas em uma chave única de célula.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {number} Chave da célula.
   */
  function chaveCelula(x, y) {
    return y * TAMANHO_TABULEIRO + x;
  }

  /**
   * Verifica se as coordenadas são inteiras e pertencem ao tabuleiro.
   * @param {*} x Coluna.
   * @param {*} y Linha.
   * @returns {boolean} true quando a coordenada é válida.
   */
  function dentroDoTabuleiro(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) &&
      x >= 0 && x < TAMANHO_TABULEIRO && y >= 0 && y < TAMANHO_TABULEIRO;
  }

  /**
   * Procura a primeira célula de um tipo na grade.
   * @param {string[][]} tabuleiro Grade 8x8.
   * @param {string} tipo Valor procurado.
   * @returns {{x: number, y: number}|null} Coordenada encontrada.
   */
  function encontrarCelulaNaGrade(tabuleiro, tipo) {
    for (let y = 0; y < TAMANHO_TABULEIRO; y += 1) {
      for (let x = 0; x < TAMANHO_TABULEIRO; x += 1) {
        if (tabuleiro[y][x] === tipo) {
          return { x: x, y: y };
        }
      }
    }
    return null;
  }

  /**
   * Procura uma célula de nave ainda intacta que não seja a reservada.
   * @param {string[][]} tabuleiro Grade 8x8.
   * @param {number} chaveReservada Chave da célula que não pode ser atingida.
   * @returns {{x: number, y: number}|null} Coordenada encontrada.
   */
  function encontrarCelulaNaoReservada(tabuleiro, chaveReservada) {
    for (let y = 0; y < TAMANHO_TABULEIRO; y += 1) {
      for (let x = 0; x < TAMANHO_TABULEIRO; x += 1) {
        if (tabuleiro[y][x] === 'nave' && chaveCelula(x, y) !== chaveReservada) {
          return { x: x, y: y };
        }
      }
    }
    return null;
  }

  /**
   * Lista as células de todas as naves de um lado.
   * @param {object} lado Lado do jogador ou da CPU.
   * @returns {Array<{x: number, y: number}>} Coordenadas das células.
   */
  function listarCelulasDaFrota(lado) {
    const celulas = [];
    lado.naves.forEach(function (nave) {
      nave.celulas.forEach(function (celula) {
        celulas.push({ x: celula.x, y: celula.y });
      });
    });
    return celulas;
  }

  /**
   * Joga uma partida até a CPU vencer, com o jogador adiando ao máximo a própria vitória.
   * @param {'facil'|'medio'|'dificil'} dificuldade Nível da IA.
   * @param {number} semente Semente da partida.
   * @returns {number} Tiros usados pela IA.
   */
  function tirosDaIA(dificuldade, semente) {
    const motor = exigirEngine();
    const inicial = motor.novoJogo({ random: criarGerador(semente), dificuldade: dificuldade });
    const agua = [];
    const navios = [];
    inicial.cpu.tabuleiro.forEach(function (linha, y) {
      linha.forEach(function (celula, x) {
        (celula === 'agua' ? agua : navios).push({ x: x, y: y });
      });
    });
    const fila = agua.concat(navios);
    const vistos = new Set();
    for (let i = 0; i < fila.length; i += 1) {
      afirmar(motor.atirarJogador(fila[i].x, fila[i].y).ok, 'tiro do jogador aceito');
      if (motor.obterEstado().fase === 'fim') {
        break;
      }
      const tiro = motor.turnoIA();
      afirmar(tiro.ok, 'turno da IA aceito');
      afirmar(!vistos.has(tiro.x + ',' + tiro.y), 'IA repetiu célula no nível ' + dificuldade);
      vistos.add(tiro.x + ',' + tiro.y);
      if (tiro.fim) {
        break;
      }
    }
    return vistos.size;
  }

  /**
   * Valida todas as regras públicas de posicionamento inicial de um lado.
   * @param {object} lado Lado do jogador ou da CPU.
   * @param {string} contexto Identificação usada nas mensagens.
   */
  function afirmarFrotaValida(lado, contexto) {
    afirmar(lado && typeof lado === 'object', contexto + ': lado inválido');
    afirmar(Array.isArray(lado.tabuleiro), contexto + ': tabuleiro deve ser array');
    afirmarIgual(lado.tabuleiro.length, TAMANHO_TABULEIRO, contexto + ': tabuleiro deve ter 8 linhas');
    let celulasNaveNaGrade = 0;
    for (let y = 0; y < TAMANHO_TABULEIRO; y += 1) {
      afirmar(Array.isArray(lado.tabuleiro[y]), contexto + ': linha do tabuleiro deve ser array');
      afirmarIgual(lado.tabuleiro[y].length, TAMANHO_TABULEIRO, contexto + ': cada linha deve ter 8 colunas');
      for (let x = 0; x < TAMANHO_TABULEIRO; x += 1) {
        const valor = lado.tabuleiro[y][x];
        afirmar(valor === 'agua' || valor === 'nave', contexto + ': célula inicial inválida em ' + x + ',' + y);
        if (valor === 'nave') {
          celulasNaveNaGrade += 1;
        }
      }
    }
    afirmar(Array.isArray(lado.naves), contexto + ': naves deve ser array');
    afirmarIgual(lado.naves.length, TOTAL_NAVES, contexto + ': devem existir 4 naves');
    afirmarIgual(lado.navesRestantes, TOTAL_NAVES, contexto + ': todas as naves devem estar restantes');
    afirmarIgual(celulasNaveNaGrade, TOTAL_CELULAS_NAVES, contexto + ': devem existir 12 células de nave na grade');
    const ocupadas = new Set();
    let totalCelulasFrota = 0;
    FROTA_ESPERADA.forEach(function (esperada) {
      const navesComId = lado.naves.filter(function (nave) {
        return nave && nave.id === esperada.id;
      });
      afirmarIgual(navesComId.length, 1, contexto + ': deve existir exatamente uma nave ' + esperada.id);
      const nave = navesComId[0];
      afirmarIgual(nave.nome, esperada.nome, contexto + ': nome incorreto para ' + esperada.id);
      afirmarIgual(nave.tamanho, esperada.tamanho, contexto + ': tamanho incorreto para ' + esperada.id);
      afirmar(Array.isArray(nave.celulas), contexto + ': células da nave devem ser array');
      afirmarIgual(nave.celulas.length, esperada.tamanho, contexto + ': quantidade de células incorreta para ' + esperada.id);
      afirmarIgual(nave.acertos, 0, contexto + ': nave inicial não deve ter acertos');
      afirmarIgual(nave.afundada, false, contexto + ': nave inicial não deve estar afundada');
      totalCelulasFrota += nave.celulas.length;
      const xs = [];
      const ys = [];
      nave.celulas.forEach(function (celula) {
        afirmar(celula && typeof celula === 'object', contexto + ': célula inválida');
        afirmar(dentroDoTabuleiro(celula.x, celula.y), contexto + ': célula fora do tabuleiro');
        const chave = chaveCelula(celula.x, celula.y);
        afirmar(!ocupadas.has(chave), contexto + ': naves sobrepostas em ' + celula.x + ',' + celula.y);
        ocupadas.add(chave);
        xs.push(celula.x);
        ys.push(celula.y);
        afirmarIgual(lado.tabuleiro[celula.y][celula.x], 'nave', contexto + ': grade deve marcar célula da nave como nave');
      });
      const mesmaLinha = ys.every(function (valor) { return valor === ys[0]; });
      const mesmaColuna = xs.every(function (valor) { return valor === xs[0]; });
      afirmar(mesmaLinha || mesmaColuna, contexto + ': nave ' + nave.id + ' deve ser horizontal ou vertical');
      const ordenadas = (mesmaLinha ? xs : ys).slice().sort(function (a, b) { return a - b; });
      for (let i = 1; i < ordenadas.length; i += 1) {
        afirmarIgual(ordenadas[i], ordenadas[i - 1] + 1, contexto + ': nave ' + nave.id + ' deve ser contígua');
      }
    });
    afirmarIgual(totalCelulasFrota, TOTAL_CELULAS_NAVES, contexto + ': frota deve somar 12 células');
    afirmarIgual(ocupadas.size, TOTAL_CELULAS_NAVES, contexto + ': frota não pode se sobrepor');
    afirmarIgual(celulasNaveNaGrade, ocupadas.size, contexto + ': grade e naves devem coincidir');
  }

  /**
   * Joga até o jogador afundar toda a frota da CPU.
   * @param {object} motor Instância do GameEngine.
   * @param {number} semente Semente do gerador.
   * @returns {{resultadoFinal: object, estadoFinal: object}} Resultado final e estado.
   */
  function jogarAteVitoriaDoJogador(motor, semente) {
    iniciarPartida(motor, semente);
    const estadoInicial = motor.obterEstado();
    const alvos = listarCelulasDaFrota(estadoInicial.cpu);
    afirmarIgual(alvos.length, TOTAL_CELULAS_NAVES, 'frota da CPU deve ter 12 células');
    let resultadoFinal = null;
    for (let i = 0; i < alvos.length; i += 1) {
      const estado = motor.obterEstado();
      afirmarIgual(estado.vezDe, 'jogador', 'deve ser vez do jogador antes do tiro');
      const alvo = alvos[i];
      const resultado = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(resultado.ok, true, 'tiro em célula de nave deve ser aceito');
      if (i < alvos.length - 1) {
        afirmarIgual(resultado.fim, false, 'jogo não deve terminar antes de afundar toda a frota');
        const tiroIA = motor.turnoIA();
        afirmarIgual(tiroIA.ok, true, 'CPU deve jogar após tiro válido do jogador');
        afirmarIgual(motor.obterEstado().fase, 'jogando', 'CPU não pode vencer antes do último acerto do jogador');
      } else {
        resultadoFinal = resultado;
      }
    }
    return { resultadoFinal: resultadoFinal, estadoFinal: motor.obterEstado() };
  }

  /**
   * Joga tiros seguros até a CPU afundar toda a frota do jogador.
   * @param {object} motor Instância do GameEngine.
   * @param {number} semente Semente do gerador.
   * @returns {{resultadoFinalIA: object, estadoFinal: object}} Resultado final e estado.
   */
  function jogarAteVitoriaDaCpu(motor, semente) {
    iniciarPartida(motor, semente);
    const inicial = motor.obterEstado();
    const ultimaNave = inicial.cpu.naves[inicial.cpu.naves.length - 1];
    const reservada = ultimaNave.celulas[0];
    const chaveReservada = chaveCelula(reservada.x, reservada.y);
    let resultadoFinalIA = null;
    for (let rodada = 0; rodada < TOTAL_CELULAS; rodada += 1) {
      const estado = motor.obterEstado();
      if (estado.fase === 'fim') {
        break;
      }
      let alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
      if (!alvo) {
        alvo = encontrarCelulaNaoReservada(estado.cpu.tabuleiro, chaveReservada);
      }
      afirmar(alvo !== null, 'jogador ficou sem tiro seguro antes da vitória da CPU');
      const tiro = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(tiro.ok, true, 'tiro seguro do jogador deve ser aceito');
      afirmarIgual(tiro.fim, false, 'jogador não pode vencer antes da CPU');
      const tiroIA = motor.turnoIA();
      afirmarIgual(tiroIA.ok, true, 'CPU deve jogar após tiro válido do jogador');
      if (tiroIA.fim) {
        resultadoFinalIA = tiroIA;
        break;
      }
    }
    afirmar(resultadoFinalIA !== null, 'CPU deve vencer dentro do limite de turnos');
    return { resultadoFinalIA: resultadoFinalIA, estadoFinal: motor.obterEstado() };
  }

  /**
   * Executa um roteiro idêntico de tiros do jogador e registra as respostas da IA.
   * @param {object} motor Instância do GameEngine.
   * @param {number} semente Semente do gerador.
   * @returns {Array<object>} Histórico determinístico da partida.
   */
  function executarRoteiroIA(motor, semente) {
    const historico = [];
    const estadoInicial = iniciarPartida(motor, semente);
    historico.push({ tipo: 'inicial', estado: clonar(estadoInicial) });
    for (let rodada = 0; rodada < RODADAS_DETERMINISTICAS; rodada += 1) {
      const estado = motor.obterEstado();
      afirmarIgual(estado.fase, 'jogando', 'partida deve continuar durante o roteiro determinístico');
      const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
      afirmar(alvo !== null, 'deve haver água para o tiro do jogador');
      const tiroJogador = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(tiroJogador.ok, true, 'tiro do jogador deve ser aceito');
      const tiroIA = motor.turnoIA();
      afirmarIgual(tiroIA.ok, true, 'tiro da CPU deve ser aceito');
      historico.push({
        tiroJogador: alvo,
        tiroIA: {
          x: tiroIA.x,
          y: tiroIA.y,
          acerto: tiroIA.acerto,
          afundou: tiroIA.afundou ? tiroIA.afundou.id : null,
          fim: tiroIA.fim,
          vencedor: tiroIA.vencedor
        },
        estado: clonar(motor.obterEstado())
      });
      if (tiroIA.fim) {
        break;
      }
    }
    return historico;
  }

  teste('expõe os quatro métodos públicos do motor', function () {
    const motor = exigirEngine();
    motor.novoJogo({ random: criarGerador(SEMENTE_PADRAO) });
    ['novoJogo', 'atirarJogador', 'turnoIA', 'obterEstado'].forEach(function (nome) {
      afirmarIgual(typeof motor[nome], 'function', 'GameEngine.' + nome + ' deve ser função');
    });
  });

  teste('novoJogo cria o estado inicial do contrato', function () {
    const motor = exigirEngine();
    const retorno = motor.novoJogo({ random: criarGerador(SEMENTE_PADRAO) });
    const estado = motor.obterEstado();
    afirmarIgualProfundo(estado, retorno, 'novoJogo deve devolver o mesmo estado consultado por obterEstado');
    afirmarIgual(estado.tamanho, TAMANHO_TABULEIRO, 'tamanho deve ser 8');
    afirmarIgual(estado.fase, 'jogando', 'fase inicial deve ser jogando');
    afirmarIgual(estado.vencedor, null, 'vencedor inicial deve ser null');
    afirmarIgual(estado.vezDe, 'jogador', 'jogador deve começar');
    afirmarIgual(estado.turno, 1, 'turno inicial deve ser 1');
    ['jogador', 'cpu'].forEach(function (nomeLado) {
      const lado = estado[nomeLado];
      afirmar(lado && typeof lado === 'object', nomeLado + ': lado deve existir');
      afirmar(Array.isArray(lado.tabuleiro), nomeLado + ': tabuleiro deve ser array');
      afirmarIgual(lado.tabuleiro.length, TAMANHO_TABULEIRO, nomeLado + ': tabuleiro deve ter 8 linhas');
      lado.tabuleiro.forEach(function (linha, y) {
        afirmar(Array.isArray(linha), nomeLado + ': linha ' + y + ' deve ser array');
        afirmarIgual(linha.length, TAMANHO_TABULEIRO, nomeLado + ': linha ' + y + ' deve ter 8 colunas');
        linha.forEach(function (celula) {
          afirmar(celula === 'agua' || celula === 'nave', nomeLado + ': célula inicial deve ser agua ou nave');
        });
      });
      afirmarIgual(lado.navesRestantes, TOTAL_NAVES, nomeLado + ': devem restar 4 naves');
    });
  });

  teste('frota de cada lado tem 4 naves com ids, nomes e tamanhos do contrato', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    ['jogador', 'cpu'].forEach(function (nomeLado) {
      const naves = estado[nomeLado].naves;
      afirmar(Array.isArray(naves), nomeLado + ': naves deve ser array');
      afirmarIgual(naves.length, TOTAL_NAVES, nomeLado + ': deve ter 4 naves');
      FROTA_ESPERADA.forEach(function (esperada) {
        const encontradas = naves.filter(function (nave) { return nave.id === esperada.id; });
        afirmarIgual(encontradas.length, 1, nomeLado + ': deve existir ' + esperada.id);
        const nave = encontradas[0];
        afirmarIgual(nave.nome, esperada.nome, nomeLado + ': nome de ' + esperada.id);
        afirmarIgual(nave.tamanho, esperada.tamanho, nomeLado + ': tamanho de ' + esperada.id);
        afirmarIgual(nave.celulas.length, esperada.tamanho, nomeLado + ': células de ' + esperada.id);
        afirmarIgual(nave.acertos, 0, nomeLado + ': acertos iniciais de ' + esperada.id);
        afirmarIgual(nave.afundada, false, nomeLado + ': afundada inicial de ' + esperada.id);
      });
    });
  });

  teste('cada lado ocupa 12 células sem sobreposição e coerentes com a grade', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    ['jogador', 'cpu'].forEach(function (nomeLado) {
      const lado = estado[nomeLado];
      const chaves = new Set();
      let total = 0;
      lado.naves.forEach(function (nave) {
        afirmar(Array.isArray(nave.celulas), nomeLado + ': células devem ser array');
        nave.celulas.forEach(function (celula) {
          afirmar(Number.isInteger(celula.x) && Number.isInteger(celula.y), nomeLado + ': coordenadas inteiras');
          afirmar(dentroDoTabuleiro(celula.x, celula.y), nomeLado + ': célula dentro do tabuleiro');
          const chave = chaveCelula(celula.x, celula.y);
          afirmar(!chaves.has(chave), nomeLado + ': naves não podem se sobrepor');
          chaves.add(chave);
          total += 1;
          afirmarIgual(lado.tabuleiro[celula.y][celula.x], 'nave', nomeLado + ': grade deve conter a nave');
        });
      });
      afirmarIgual(total, TOTAL_CELULAS_NAVES, nomeLado + ': 12 células de nave');
      afirmarIgual(chaves.size, TOTAL_CELULAS_NAVES, nomeLado + ': 12 células únicas');
      let naGrade = 0;
      lado.tabuleiro.forEach(function (linha) {
        linha.forEach(function (celula) {
          if (celula === 'nave') {
            naGrade += 1;
          }
        });
      });
      afirmarIgual(naGrade, TOTAL_CELULAS_NAVES, nomeLado + ': grade deve ter 12 células nave');
    });
  });

  teste('posicionamento é válido em 100 partidas seguidas', function () {
    const motor = exigirEngine();
    for (let rodada = 0; rodada < PARTIDAS_PLACEMENT; rodada += 1) {
      const semente = SEMENTE_PADRAO + rodada * 97;
      const estado = motor.novoJogo({ random: criarGerador(semente) });
      const contexto = 'partida ' + rodada;
      afirmarFrotaValida(estado.jogador, contexto + ' jogador');
      afirmarFrotaValida(estado.cpu, contexto + ' cpu');
    }
  });

  teste('obterEstado devolve cópia profunda', function () {
    const motor = exigirEngine();
    const estadoInicial = motor.novoJogo({ random: criarGerador(SEMENTE_PADRAO) });
    const antes = clonar(estadoInicial);
    const estado = motor.obterEstado();
    tentarAlterar(estado, 'tamanho', 7);
    tentarAlterar(estado, 'fase', 'fim');
    tentarAlterar(estado, 'vencedor', 'cpu');
    tentarAlterar(estado, 'vezDe', null);
    tentarAlterar(estado, 'turno', 99);
    tentarAlterar(estado.jogador, 'navesRestantes', 0);
    tentarAlterar(estado.jogador.naves[0], 'afundada', true);
    tentarAlterar(estado.jogador.naves[0].celulas[0], 'x', 99);
    tentarAlterar(estado.jogador.naves, 'length', 0);
    tentarAlterar(estado.jogador.tabuleiro[0], 0, 'acerto');
    tentarAlterar(estado.cpu, 'navesRestantes', 99);
    tentarAlterar(estado.cpu.naves[0], 'afundada', true);
    tentarAlterar(estado.cpu.naves[0].celulas[0], 'y', 99);
    tentarAlterar(estado.cpu.tabuleiro[0], 0, 'erro');
    const depois = motor.obterEstado();
    afirmarIgualProfundo(depois, antes, 'alterar o retorno de obterEstado não pode afetar o jogo');
  });

  teste('tiro válido na água marca erro e passa a vez', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
    afirmar(alvo !== null, 'deve haver água no tabuleiro da CPU');
    const resultado = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(resultado.ok, true, 'tiro válido deve ser aceito');
    afirmarIgual(resultado.x, alvo.x, 'resultado deve manter x');
    afirmarIgual(resultado.y, alvo.y, 'resultado deve manter y');
    afirmarIgual(resultado.acerto, false, 'água não é acerto');
    afirmarIgual(resultado.afundou, null, 'água não afunda nave');
    afirmarIgual(resultado.fim, false, 'jogo continua');
    afirmarIgual(resultado.vencedor, null, 'sem vencedor');
    const depois = motor.obterEstado();
    afirmarIgual(depois.cpu.tabuleiro[alvo.y][alvo.x], 'erro', 'água atingida vira erro');
    afirmarIgual(depois.vezDe, 'cpu', 'vez deve passar para a CPU');
    afirmarIgual(depois.turno, 1, 'turno não muda no tiro do jogador');
  });

  teste('tiro válido em nave marca acerto e contabiliza o dano', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const naveAlvo = estado.cpu.naves[0];
    const alvo = naveAlvo.celulas[0];
    const resultado = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(resultado.ok, true, 'tiro em nave deve ser aceito');
    afirmarIgual(resultado.acerto, true, 'célula de nave é acerto');
    afirmarIgual(resultado.afundou, null, 'nave com mais de uma célula não afunda no primeiro tiro');
    afirmarIgual(resultado.fim, false, 'jogo continua');
    const depois = motor.obterEstado();
    afirmarIgual(depois.cpu.tabuleiro[alvo.y][alvo.x], 'acerto', 'célula atingida vira acerto');
    const naveDepois = depois.cpu.naves.filter(function (nave) { return nave.id === naveAlvo.id; })[0];
    afirmarIgual(naveDepois.acertos, 1, 'acertos da nave devem aumentar');
    afirmarIgual(naveDepois.afundada, false, 'nave ainda não afundou');
    afirmarIgual(depois.cpu.navesRestantes, TOTAL_NAVES, 'nenhuma nave afundou');
    afirmarIgual(depois.vezDe, 'cpu', 'vez deve passar para a CPU');
  });

  teste('tiro repetido em água é recusado sem mudar o estado', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
    const primeiro = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(primeiro.ok, true, 'primeiro tiro deve ser aceito');
    const tiroIA = motor.turnoIA();
    afirmarIgual(tiroIA.ok, true, 'CPU deve devolver a vez');
    const antes = motor.obterEstado();
    afirmarIgual(antes.vezDe, 'jogador', 'deve ser vez do jogador');
    const repetido = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(repetido.ok, false, 'tiro repetido deve ser recusado');
    afirmarIgual(repetido.motivo, 'repetido', 'motivo deve ser repetido');
    afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa não pode alterar o estado');
  });

  teste('tiro repetido em acerto é recusado sem mudar o estado', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const alvo = estado.cpu.naves[0].celulas[0];
    const primeiro = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(primeiro.ok, true, 'primeiro tiro deve ser aceito');
    const tiroIA = motor.turnoIA();
    afirmarIgual(tiroIA.ok, true, 'CPU deve devolver a vez');
    const antes = motor.obterEstado();
    const repetido = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(repetido.ok, false, 'tiro repetido deve ser recusado');
    afirmarIgual(repetido.motivo, 'repetido', 'motivo deve ser repetido');
    afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa não pode alterar o estado');
  });

  teste('tiros fora do tabuleiro são recusados sem mudar o estado', function () {
    const motor = exigirEngine();
    iniciarPartida(motor);
    const antes = motor.obterEstado();
    const casos = [[-1, 0], [8, 0], [0, -1], [0, 8], [-1, -1], [8, 8], [7.5, 3]];
    casos.forEach(function (coordenada) {
      const resultado = motor.atirarJogador(coordenada[0], coordenada[1]);
      afirmarIgual(resultado.ok, false, 'coordenada fora deve ser recusada: ' + coordenada.join(','));
      afirmarIgual(resultado.motivo, 'fora_do_tabuleiro', 'motivo de coordenada fora');
      afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa fora do tabuleiro não altera o estado');
    });
  });

  teste('tiros não inteiros são recusados sem mudar o estado', function () {
    const motor = exigirEngine();
    iniciarPartida(motor);
    const antes = motor.obterEstado();
    const casos = [[1.5, 0], [0, 2.5], [NaN, 0], [0, Infinity], [Infinity, 0], [null, 0], [undefined, 0], ['2', 2], [{}, 0]];
    casos.forEach(function (coordenada) {
      const resultado = motor.atirarJogador(coordenada[0], coordenada[1]);
      afirmarIgual(resultado.ok, false, 'valor não inteiro deve ser recusado');
      afirmarIgual(resultado.motivo, 'fora_do_tabuleiro', 'motivo de valor não inteiro');
      afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa não inteira não altera o estado');
    });
  });

  teste('precedência das recusas favorece nao_e_sua_vez sobre fora e repetido', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
    const tiro = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(tiro.ok, true, 'tiro inicial deve ser aceito');
    const antes = motor.obterEstado();
    afirmarIgual(antes.vezDe, 'cpu', 'vez deve ser da CPU');
    const fora = motor.atirarJogador(-1, 0);
    afirmarIgual(fora.ok, false, 'tiro fora na vez da CPU deve ser recusado');
    afirmarIgual(fora.motivo, 'nao_e_sua_vez', 'nao_e_sua_vez vem antes de fora_do_tabuleiro');
    const repetido = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(repetido.ok, false, 'tiro repetido na vez da CPU deve ser recusado');
    afirmarIgual(repetido.motivo, 'nao_e_sua_vez', 'nao_e_sua_vez vem antes de repetido');
    afirmarIgualProfundo(motor.obterEstado(), antes, 'recusas não alteram o estado');
  });

  teste('alternância estrita de turnos e contador incrementado por turnoIA', function () {
    const motor = exigirEngine();
    iniciarPartida(motor);
    for (let rodada = 0; rodada < 3; rodada += 1) {
      const antes = motor.obterEstado();
      afirmarIgual(antes.vezDe, 'jogador', 'deve ser vez do jogador');
      afirmarIgual(antes.turno, rodada + 1, 'turno deve começar em 1 e subir após cada turnoIA');
      const alvo = encontrarCelulaNaGrade(antes.cpu.tabuleiro, 'agua');
      afirmar(alvo !== null, 'deve haver água para o tiro');
      const tiro = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(tiro.ok, true, 'tiro do jogador deve ser aceito');
      const depoisTiro = motor.obterEstado();
      afirmarIgual(depoisTiro.vezDe, 'cpu', 'vez deve passar para a CPU');
      afirmarIgual(depoisTiro.turno, rodada + 1, 'turno não muda no tiro do jogador');
      const tiroIA = motor.turnoIA();
      afirmarIgual(tiroIA.ok, true, 'CPU deve jogar');
      const depoisIA = motor.obterEstado();
      afirmarIgual(depoisIA.vezDe, 'jogador', 'vez deve voltar ao jogador');
      afirmarIgual(depoisIA.turno, rodada + 2, 'turno deve incrementar após turnoIA');
      afirmarIgual(depoisIA.fase, 'jogando', 'partida continua');
    }
  });

  teste('atirarJogador é recusado no turno da CPU sem mudar o estado', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
    const tiro = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(tiro.ok, true, 'tiro inicial deve ser aceito');
    const antes = motor.obterEstado();
    afirmarIgual(antes.vezDe, 'cpu', 'vez deve ser da CPU');
    const outroAlvo = encontrarCelulaNaGrade(antes.cpu.tabuleiro, 'agua');
    afirmar(outroAlvo !== null, 'deve existir outra água');
    const recusa = motor.atirarJogador(outroAlvo.x, outroAlvo.y);
    afirmarIgual(recusa.ok, false, 'tiro fora da vez deve ser recusado');
    afirmarIgual(recusa.motivo, 'nao_e_sua_vez', 'motivo deve ser nao_e_sua_vez');
    afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa não altera o estado');
  });

  teste('turnoIA é recusado no turno do jogador sem mudar o estado', function () {
    const motor = exigirEngine();
    iniciarPartida(motor);
    const inicial = motor.obterEstado();
    afirmarIgual(inicial.vezDe, 'jogador', 'jogador começa');
    const recusaInicial = motor.turnoIA();
    afirmarIgual(recusaInicial.ok, false, 'turnoIA não pode agir no turno do jogador');
    afirmarIgual(recusaInicial.motivo, 'nao_e_sua_vez', 'motivo inicial deve ser nao_e_sua_vez');
    afirmarIgualProfundo(motor.obterEstado(), inicial, 'recusa inicial não altera o estado');
    const alvo = encontrarCelulaNaGrade(inicial.cpu.tabuleiro, 'agua');
    const tiro = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(tiro.ok, true, 'tiro deve ser aceito');
    const tiroIA = motor.turnoIA();
    afirmarIgual(tiroIA.ok, true, 'CPU deve jogar uma vez');
    const depois = motor.obterEstado();
    afirmarIgual(depois.turno, 2, 'turno deve ter subido');
    const recusaDepois = motor.turnoIA();
    afirmarIgual(recusaDepois.ok, false, 'turnoIA não pode jogar duas vezes seguidas');
    afirmarIgual(recusaDepois.motivo, 'nao_e_sua_vez', 'motivo deve ser nao_e_sua_vez');
    afirmarIgualProfundo(motor.obterEstado(), depois, 'recusa posterior não altera o estado');
  });

  teste('turnoIA aplica o tiro da CPU ao tabuleiro do jogador', function () {
    const motor = exigirEngine();
    const estado = iniciarPartida(motor);
    const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
    const tiro = motor.atirarJogador(alvo.x, alvo.y);
    afirmarIgual(tiro.ok, true, 'tiro do jogador deve ser aceito');
    const antesIA = motor.obterEstado();
    const resultado = motor.turnoIA();
    afirmarIgual(resultado.ok, true, 'turnoIA deve retornar sucesso');
    afirmar(Number.isInteger(resultado.x) && Number.isInteger(resultado.y), 'coordenadas da CPU devem ser inteiras');
    afirmar(dentroDoTabuleiro(resultado.x, resultado.y), 'coordenadas da CPU devem estar no tabuleiro');
    afirmarIgual(typeof resultado.acerto, 'boolean', 'acerto deve ser booleano');
    afirmarIgual(typeof resultado.fim, 'boolean', 'fim deve ser booleano');
    afirmarIgual(resultado.fim, false, 'jogo continua no primeiro turno da CPU');
    afirmarIgual(resultado.vencedor, null, 'sem vencedor');
    const celulaAntes = antesIA.jogador.tabuleiro[resultado.y][resultado.x];
    afirmar(celulaAntes === 'agua' || celulaAntes === 'nave', 'CPU deve atirar em célula não atingida');
    afirmarIgual(resultado.acerto, celulaAntes === 'nave', 'acerto deve refletir o tabuleiro do jogador');
    const depois = motor.obterEstado();
    afirmarIgual(depois.jogador.tabuleiro[resultado.y][resultado.x], resultado.acerto ? 'acerto' : 'erro', 'tiro deve ser marcado');
    afirmarIgual(depois.vezDe, 'jogador', 'vez deve voltar ao jogador');
    afirmarIgual(depois.turno, 2, 'turno deve subir após turnoIA');
  });

  teste('afundamento de navio atualiza acertos, afundada e navesRestantes', function () {
    const motor = exigirEngine();
    const inicial = iniciarPartida(motor, SEMENTE_PADRAO + 11);
    const naveAlvo = inicial.cpu.naves[0];
    const celulas = naveAlvo.celulas.map(function (celula) { return { x: celula.x, y: celula.y }; });
    afirmar(celulas.length >= 2, 'navio alvo deve ter pelo menos 2 células');
    for (let i = 0; i < celulas.length; i += 1) {
      const antes = motor.obterEstado();
      afirmarIgual(antes.vezDe, 'jogador', 'deve ser vez do jogador');
      const alvo = celulas[i];
      const resultado = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(resultado.ok, true, 'tiro em célula do navio deve ser aceito');
      afirmarIgual(resultado.acerto, true, 'tiro no navio deve acertar');
      afirmarIgual(resultado.fim, false, 'afundar um navio não encerra a partida');
      const depois = motor.obterEstado();
      const naveAtual = depois.cpu.naves.filter(function (nave) { return nave.id === naveAlvo.id; })[0];
      afirmarIgual(naveAtual.acertos, i + 1, 'acertos devem subir a cada célula atingida');
      if (i < celulas.length - 1) {
        afirmarIgual(resultado.afundou, null, 'navio ainda não afundou');
        afirmarIgual(naveAtual.afundada, false, 'afundada deve continuar false');
        const tiroIA = motor.turnoIA();
        afirmarIgual(tiroIA.ok, true, 'CPU deve jogar entre os tiros');
        afirmarIgual(motor.obterEstado().fase, 'jogando', 'partida continua');
      } else {
        afirmar(resultado.afundou !== null, 'último tiro deve informar navio afundado');
        afirmarIgual(resultado.afundou.id, naveAlvo.id, 'afundou deve ser o navio atingido');
        afirmarIgual(resultado.afundou.afundada, true, 'navio retornado deve estar afundado');
        afirmarIgual(naveAtual.afundada, true, 'navio no estado deve estar afundado');
        afirmarIgual(resultado.vencedor, null, 'ainda restam outros navios');
        const fim = motor.obterEstado();
        afirmarIgual(fim.cpu.navesRestantes, TOTAL_NAVES - 1, 'navesRestantes deve diminuir em 1');
        celulas.forEach(function (celula) {
          afirmarIgual(fim.cpu.tabuleiro[celula.y][celula.x], 'acerto', 'célula de navio afundado continua acerto');
        });
      }
    }
  });

  teste('vitória do jogador ao afundar toda a frota da CPU', function () {
    const motor = exigirEngine();
    const partida = jogarAteVitoriaDoJogador(motor, SEMENTE_PADRAO + 23);
    const resultado = partida.resultadoFinal;
    const fim = partida.estadoFinal;
    afirmarIgual(resultado.ok, true, 'último tiro deve ser aceito');
    afirmarIgual(resultado.acerto, true, 'último tiro deve acertar');
    afirmarIgual(resultado.fim, true, 'último tiro deve encerrar o jogo');
    afirmarIgual(resultado.vencedor, 'jogador', 'resultado deve apontar jogador como vencedor');
    afirmarIgual(fim.fase, 'fim', 'fase deve ser fim');
    afirmarIgual(fim.vencedor, 'jogador', 'estado deve apontar jogador como vencedor');
    afirmarIgual(fim.vezDe, null, 'vezDe deve ser null no fim');
    afirmarIgual(fim.cpu.navesRestantes, 0, 'nenhuma nave da CPU deve restar');
    fim.cpu.naves.forEach(function (nave) {
      afirmarIgual(nave.afundada, true, 'toda nave da CPU deve estar afundada');
      afirmarIgual(nave.acertos, nave.tamanho, 'toda nave da CPU deve ter todos os acertos');
    });
    let acertosNaGrade = 0;
    fim.cpu.tabuleiro.forEach(function (linha) {
      linha.forEach(function (celula) {
        if (celula === 'acerto') {
          acertosNaGrade += 1;
        }
      });
    });
    afirmarIgual(acertosNaGrade, TOTAL_CELULAS_NAVES, 'grade da CPU deve ter 12 acertos');
  });

  teste('derrota: CPU vence ao afundar toda a frota do jogador', function () {
    const motor = exigirEngine();
    const partida = jogarAteVitoriaDaCpu(motor, SEMENTE_PADRAO + 37);
    const resultado = partida.resultadoFinalIA;
    const fim = partida.estadoFinal;
    afirmarIgual(resultado.ok, true, 'último tiro da CPU deve ser aceito');
    afirmarIgual(resultado.acerto, true, 'tiro final da CPU deve acertar');
    afirmar(resultado.afundou !== null, 'tiro final da CPU deve afundar um navio');
    afirmarIgual(resultado.fim, true, 'último tiro da CPU deve encerrar o jogo');
    afirmarIgual(resultado.vencedor, 'cpu', 'resultado deve apontar CPU como vencedora');
    afirmarIgual(fim.fase, 'fim', 'fase deve ser fim');
    afirmarIgual(fim.vencedor, 'cpu', 'estado deve apontar CPU como vencedora');
    afirmarIgual(fim.vezDe, null, 'vezDe deve ser null no fim');
    afirmarIgual(fim.jogador.navesRestantes, 0, 'nenhuma nave do jogador deve restar');
    fim.jogador.naves.forEach(function (nave) {
      afirmarIgual(nave.afundada, true, 'toda nave do jogador deve estar afundada');
      afirmarIgual(nave.acertos, nave.tamanho, 'toda nave do jogador deve ter todos os acertos');
    });
    const antes = motor.obterEstado();
    const recusa = motor.atirarJogador(0, 0);
    afirmarIgual(recusa.ok, false, 'jogo encerrado recusa novo tiro');
    afirmarIgual(recusa.motivo, 'jogo_encerrado', 'motivo deve ser jogo_encerrado');
    afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa após derrota não altera o estado');
  });

  teste('recusa após o fim usa jogo_encerrado com precedência e não altera o estado', function () {
    const motor = exigirEngine();
    jogarAteVitoriaDoJogador(motor, SEMENTE_PADRAO + 51);
    const antes = motor.obterEstado();
    afirmarIgual(antes.fase, 'fim', 'partida deve estar encerrada');
    const agua = encontrarCelulaNaGrade(antes.cpu.tabuleiro, 'agua');
    afirmar(agua !== null, 'deve existir água não atingida');
    const celulaAtingida = antes.cpu.naves[0].celulas[0];
    const tentativas = [
      function () { return motor.atirarJogador(agua.x, agua.y); },
      function () { return motor.atirarJogador(celulaAtingida.x, celulaAtingida.y); },
      function () { return motor.atirarJogador(-1, 0); },
      function () { return motor.atirarJogador(1.5, 2); },
      function () { return motor.turnoIA(); }
    ];
    tentativas.forEach(function (tentativa) {
      const resultado = tentativa();
      afirmarIgual(resultado.ok, false, 'toda ação após o fim deve ser recusada');
      afirmarIgual(resultado.motivo, 'jogo_encerrado', 'jogo_encerrado tem precedência sobre outras recusas');
      afirmarIgualProfundo(motor.obterEstado(), antes, 'recusa após o fim não altera o estado');
    });
  });

  teste('IA nunca repete célula e informa acerto coerente com o tabuleiro', function () {
    const motor = exigirEngine();
    iniciarPartida(motor, SEMENTE_PADRAO + 61);
    const vistos = new Set();
    let turnosIA = 0;
    while (motor.obterEstado().fase === 'jogando') {
      const estado = motor.obterEstado();
      const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
      if (!alvo) {
        break;
      }
      const tiro = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(tiro.ok, true, 'tiro do jogador deve ser aceito');
      const antesIA = motor.obterEstado();
      afirmarIgual(antesIA.vezDe, 'cpu', 'vez deve ser da CPU');
      const resultado = motor.turnoIA();
      afirmarIgual(resultado.ok, true, 'turnoIA deve ser aceito');
      afirmar(Number.isInteger(resultado.x) && Number.isInteger(resultado.y), 'IA deve informar coordenadas inteiras');
      afirmar(dentroDoTabuleiro(resultado.x, resultado.y), 'IA deve atirar dentro do tabuleiro');
      const chave = chaveCelula(resultado.x, resultado.y);
      afirmar(!vistos.has(chave), 'IA não pode repetir a célula ' + resultado.x + ',' + resultado.y);
      vistos.add(chave);
      const celulaAntes = antesIA.jogador.tabuleiro[resultado.y][resultado.x];
      afirmar(celulaAntes === 'agua' || celulaAntes === 'nave', 'IA deve atirar em célula nunca atingida');
      afirmarIgual(resultado.acerto, celulaAntes === 'nave', 'acerto deve refletir a célula do jogador');
      const depois = motor.obterEstado();
      afirmarIgual(depois.jogador.tabuleiro[resultado.y][resultado.x], resultado.acerto ? 'acerto' : 'erro', 'tiro da IA deve ser registrado');
      turnosIA += 1;
      if (resultado.fim) {
        break;
      }
    }
    afirmar(turnosIA >= MINIMO_TURNOS_IA, 'IA deve realizar vários turnos sem repetir células');
    afirmarIgual(vistos.size, turnosIA, 'cada turno da IA deve gerar uma célula nova');
  });

  teste('IA persegue um navio atingido no turno seguinte', function () {
    const motor = exigirEngine();
    iniciarPartida(motor, SEMENTE_PADRAO + 73);
    let acertoPendente = null;
    let perseguiu = false;
    for (let rodada = 0; rodada < CELULAS_AGUA; rodada += 1) {
      const estado = motor.obterEstado();
      if (estado.fase !== 'jogando') {
        break;
      }
      const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
      if (!alvo) {
        break;
      }
      const tiro = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(tiro.ok, true, 'tiro do jogador deve ser aceito');
      const resultado = motor.turnoIA();
      afirmarIgual(resultado.ok, true, 'turnoIA deve ser aceito');
      if (acertoPendente !== null) {
        const distancia = Math.abs(resultado.x - acertoPendente.x) + Math.abs(resultado.y - acertoPendente.y);
        afirmarIgual(distancia, 1, 'após acerto não afundado a IA deve atirar em célula vizinha');
        perseguiu = true;
        break;
      }
      if (resultado.acerto === true && resultado.afundou === null && resultado.fim === false) {
        acertoPendente = { x: resultado.x, y: resultado.y };
      }
      if (resultado.fim) {
        break;
      }
    }
    afirmar(acertoPendente !== null, 'IA deveria acertar algum navio sem afundá-lo de imediato');
    afirmar(perseguiu, 'IA deveria perseguir o navio atingido no turno seguinte');
  });

  teste('opcoes.random determinístico repete o posicionamento', function () {
    const motor = exigirEngine();
    const semente = SEMENTE_PADRAO + 89;
    const primeiro = clonar(motor.novoJogo({ random: criarGerador(semente) }));
    const segundo = clonar(motor.novoJogo({ random: criarGerador(semente) }));
    afirmarIgualProfundo(segundo, primeiro, 'mesma semente deve gerar o mesmo posicionamento inicial');
  });

  teste('opcoes.random determinístico repete as decisões da IA', function () {
    const motor = exigirEngine();
    const semente = SEMENTE_PADRAO + 101;
    const primeiro = executarRoteiroIA(motor, semente);
    const segundo = executarRoteiroIA(motor, semente);
    afirmarIgual(primeiro.length, RODADAS_DETERMINISTICAS + 1, 'roteiro deve registrar todas as rodadas');
    afirmarIgualProfundo(segundo, primeiro, 'mesma semente e mesmos tiros devem gerar as mesmas jogadas da IA');
  });

  teste('opcoes.random é consultado no posicionamento e pela IA', function () {
    const motor = exigirEngine();
    const gerador = criarGerador(SEMENTE_PADRAO + 113);
    let chamadas = 0;
    function randomObservado() {
      chamadas += 1;
      return gerador();
    }
    motor.novoJogo({ random: randomObservado });
    afirmar(chamadas > 0, 'opcoes.random deve ser usado no posicionamento');
    let consultouIA = false;
    for (let rodada = 0; rodada < MAX_TENTATIVAS_RANDOM_IA; rodada += 1) {
      const estado = motor.obterEstado();
      if (estado.fase !== 'jogando') {
        break;
      }
      const alvo = encontrarCelulaNaGrade(estado.cpu.tabuleiro, 'agua');
      if (!alvo) {
        break;
      }
      const tiro = motor.atirarJogador(alvo.x, alvo.y);
      afirmarIgual(tiro.ok, true, 'tiro do jogador deve ser aceito');
      const antes = chamadas;
      const resultadoIA = motor.turnoIA();
      afirmarIgual(resultadoIA.ok, true, 'turnoIA deve ser aceito');
      if (chamadas > antes) {
        consultouIA = true;
        break;
      }
    }
    afirmar(consultouIA, 'opcoes.random deve ser consultado pela IA durante a partida');
  });

  teste('dificuldade padrão é médio e valores desconhecidos caem no padrão', function () {
    const motor = exigirEngine();
    afirmarIgual(motor.novoJogo().dificuldade, 'medio', 'padrão');
    afirmarIgual(motor.novoJogo({ dificuldade: 'impossivel' }).dificuldade, 'medio', 'desconhecida');
    afirmarIgual(motor.novoJogo({ dificuldade: 'dificil' }).dificuldade, 'dificil', 'difícil');
  });

  teste('cada dificuldade vence sem repetir célula', function () {
    ['facil', 'medio', 'dificil'].forEach(function (dificuldade) {
      tirosDaIA(dificuldade, SEMENTE_PADRAO);
    });
  });

  teste('níveis mais altos precisam de menos tiros em média', function () {
    const media = function (dificuldade) {
      let total = 0;
      for (let i = 0; i < PARTIDAS_DIFICULDADE; i += 1) {
        total += tirosDaIA(dificuldade, i + 1);
      }
      return total / PARTIDAS_DIFICULDADE;
    };
    const facil = media('facil');
    const medio = media('medio');
    const dificil = media('dificil');
    afirmar(facil > medio + 5, 'fácil (' + facil + ') deve ser bem pior que médio (' + medio + ')');
    afirmar(dificil < medio, 'difícil (' + dificil + ') deve superar médio (' + medio + ')');
  });

  teste('frota escolhida pelo jogador é respeitada', function () {
    const motor = exigirEngine();
    const estado = motor.novoJogo({ frota: FROTA_MANUAL });
    estado.jogador.naves.forEach(function (nave, indice) {
      afirmarIgualProfundo(nave.celulas[0], { x: 0, y: indice * 2 }, 'origem de ' + nave.id);
      afirmarIgual(nave.celulas.length, nave.tamanho, 'tamanho de ' + nave.id);
    });
  });

  teste('frota inválida é recusada sem alterar a partida', function () {
    const motor = exigirEngine();
    iniciarPartida(motor);
    const antes = motor.obterEstado();
    const invalidas = [
      FROTA_MANUAL.slice(1),
      FROTA_MANUAL.map(function (item) { return { id: item.id, x: 0, y: 0, horizontal: true }; }),
      FROTA_MANUAL.map(function (item) { return { id: item.id, x: 7, y: item.y, horizontal: true }; }),
      FROTA_MANUAL.map(function (item) { return { id: item.id, x: 0.5, y: item.y, horizontal: true }; })
    ];
    invalidas.forEach(function (frota) {
      let lancou = false;
      try {
        motor.novoJogo({ frota: frota });
      } catch (erro) {
        lancou = true;
      }
      afirmar(lancou, 'deveria recusar ' + JSON.stringify(frota));
      afirmarIgualProfundo(motor.obterEstado(), antes, 'estado preservado');
    });
  });

  teste('novoJogo funciona sem opcoes.random usando o padrão', function () {
    const motor = exigirEngine();
    const estado = motor.novoJogo();
    afirmarIgual(estado.tamanho, TAMANHO_TABULEIRO, 'tamanho deve ser 8');
    afirmarIgual(estado.fase, 'jogando', 'fase inicial deve ser jogando');
    afirmarIgual(estado.vencedor, null, 'vencedor inicial deve ser null');
    afirmarIgual(estado.vezDe, 'jogador', 'jogador deve começar');
    afirmarIgual(estado.turno, 1, 'turno inicial deve ser 1');
    afirmarFrotaValida(estado.jogador, 'jogador sem opcoes.random');
    afirmarFrotaValida(estado.cpu, 'cpu sem opcoes.random');
  });

  /**
   * Executa todos os testes registrados e coleta os resultados.
   * @returns {Array<{nome: string, passou: boolean, erro: string}>} Resultados dos testes.
   */
  function executarTestes() {
    return testes.map(function (item) {
      try {
        item.funcao();
        return { nome: item.nome, passou: true, erro: '' };
      } catch (erro) {
        return {
          nome: item.nome,
          passou: false,
          erro: erro && erro.message ? erro.message : String(erro)
        };
      }
    });
  }

  /**
   * Remove todos os filhos de um elemento do DOM.
   * @param {Element} elemento Elemento a limpar.
   */
  function limparElemento(elemento) {
    while (elemento.firstChild) {
      elemento.removeChild(elemento.firstChild);
    }
  }

  /**
   * Renderiza os resultados na página de testes.
   * @param {Array<{nome: string, passou: boolean, erro: string}>} resultados Resultados.
   */
  function renderizarNoNavegador(resultados) {
    const lista = document.getElementById('lista-testes');
    const resumo = document.getElementById('resumo');
    if (!lista || !resumo) {
      return;
    }
    limparElemento(lista);
    let falharam = 0;
    resultados.forEach(function (resultado) {
      if (!resultado.passou) {
        falharam += 1;
      }
      const item = document.createElement('li');
      item.className = resultado.passou ? 'teste passou' : 'teste falhou';
      const status = document.createElement('span');
      status.className = 'status';
      status.textContent = resultado.passou ? 'PASSOU' : 'FALHOU';
      const nome = document.createElement('span');
      nome.className = 'nome';
      nome.textContent = resultado.nome;
      item.appendChild(status);
      item.appendChild(nome);
      if (!resultado.passou) {
        const detalhe = document.createElement('pre');
        detalhe.className = 'detalhe';
        detalhe.textContent = resultado.erro;
        item.appendChild(detalhe);
      }
      lista.appendChild(item);
    });
    const total = resultados.length;
    const passaram = total - falharam;
    resumo.className = falharam === 0 ? 'resumo passou' : 'resumo falhou';
    resumo.textContent = falharam === 0
      ? 'Todos os ' + total + ' testes passaram.'
      : passaram + ' de ' + total + ' testes passaram; ' + falharam + ' falharam.';
  }

  /**
   * Escreve uma linha na saída de terminal.
   * @param {string} linha Texto da linha.
   */
  function escreverSaida(linha) {
    if (typeof process !== 'undefined' && process.stdout && typeof process.stdout.write === 'function') {
      process.stdout.write(linha + '\n');
    }
  }

  /**
   * Informa os resultados no terminal e define o código de saída para CI.
   * @param {Array<{nome: string, passou: boolean, erro: string}>} resultados Resultados.
   */
  function reportarNoTerminal(resultados) {
    let falharam = 0;
    resultados.forEach(function (resultado) {
      if (resultado.passou) {
        escreverSaida('PASSOU  ' + resultado.nome);
      } else {
        falharam += 1;
        escreverSaida('FALHOU  ' + resultado.nome + ': ' + resultado.erro);
      }
    });
    const total = resultados.length;
    const passaram = total - falharam;
    escreverSaida('');
    if (falharam === 0) {
      escreverSaida('Resumo: todos os ' + total + ' testes passaram.');
    } else {
      escreverSaida('Resumo: ' + passaram + ' de ' + total + ' testes passaram; ' + falharam + ' falharam.');
    }
    if (typeof process !== 'undefined' && process.versions && process.versions.node) {
      process.exitCode = falharam > 0 ? 1 : 0;
    }
  }

  /**
   * Executa a suíte no navegador ou no terminal.
   */
  function iniciar() {
    const resultados = executarTestes();
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
      renderizarNoNavegador(resultados);
    } else {
      reportarNoTerminal(resultados);
    }
  }

  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
