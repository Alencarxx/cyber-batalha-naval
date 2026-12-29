'use strict';

(function () {
  const fs = require('fs');
  const path = require('path');
  const vm = require('vm');

  const CODIGO_PLACAR = fs.readFileSync(path.join(__dirname, 'placar.js'), 'utf8');
  const PREFIXO_CHAVE = 'cyber-batalha-naval:';
  const DIFICULDADES = Object.freeze(['facil', 'medio', 'dificil']);
  const REGISTRO_ZERADO = Object.freeze({ vitorias: 0, derrotas: 0, melhor: null });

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
    afirmarIgual(JSON.stringify(real), JSON.stringify(esperado), mensagem);
  }

  /**
   * Cria um localStorage em memória para isolar os testes.
   * @returns {Object} Armazenamento com getItem, setItem, removeItem e o mapa de dados.
   */
  function criarArmazenamento() {
    const dados = Object.create(null);
    return {
      dados: dados,
      getItem: function (chave) {
        return Object.prototype.hasOwnProperty.call(dados, chave) ? dados[chave] : null;
      },
      setItem: function (chave, valor) {
        dados[chave] = String(valor);
      },
      removeItem: function (chave) {
        delete dados[chave];
      }
    };
  }

  /**
   * Carrega placar.js em um contexto isolado com o localStorage informado.
   * @param {Object|undefined} armazenamento Objeto exposto como `window.localStorage`.
   * @returns {Object} API `GamePlacar` carregada.
   */
  function carregarPlacar(armazenamento) {
    const janela = {};
    if (armazenamento !== undefined) {
      janela.localStorage = armazenamento;
    }
    vm.runInNewContext(CODIGO_PLACAR, { window: janela });
    return janela.GamePlacar;
  }

  /**
   * Cria um localStorage cujos métodos lançam erro, simulando bloqueio do navegador.
   * @returns {Object} Armazenamento que sempre lança Error.
   */
  function criarArmazenamentoComErro() {
    const falhar = function () {
      throw new Error('Acesso ao localStorage negado');
    };
    return {
      getItem: falhar,
      setItem: falhar,
      removeItem: falhar
    };
  }

  /**
   * Lista as chaves persistidas com o prefixo do jogo.
   * @param {Object} armazenamento Armazenamento em memória.
   * @returns {Array<string>} Chaves do jogo.
   */
  function chavesDoJogo(armazenamento) {
    return Object.keys(armazenamento.dados).filter(function (chave) {
      return chave.indexOf(PREFIXO_CHAVE) === 0;
    });
  }

  teste('expõe exatamente os três métodos públicos do contrato', function () {
    const placar = carregarPlacar(criarArmazenamento());
    afirmar(Object.isFrozen(placar), 'GamePlacar deve ser congelado');
    afirmarIgualProfundo(Object.keys(placar).sort(), ['obter', 'registrar', 'zerar'], 'métodos públicos');
    ['obter', 'registrar', 'zerar'].forEach(function (nome) {
      afirmarIgual(typeof placar[nome], 'function', 'GamePlacar.' + nome + ' deve ser função');
    });
  });

  teste('começa zerado em todas as dificuldades', function () {
    const placar = carregarPlacar(criarArmazenamento());
    DIFICULDADES.forEach(function (dificuldade) {
      afirmarIgualProfundo(placar.obter(dificuldade), REGISTRO_ZERADO, 'inicial de ' + dificuldade);
    });
  });

  teste('registrar vitória contabiliza e guarda a melhor marca', function () {
    const armazenamento = criarArmazenamento();
    const placar = carregarPlacar(armazenamento);
    const atualizado = placar.registrar('medio', true, 24);
    afirmarIgualProfundo(atualizado, { vitorias: 1, derrotas: 0, melhor: 24 }, 'retorno de registrar');
    afirmarIgualProfundo(placar.obter('medio'), atualizado, 'obter reflete o registro');
    const chaves = chavesDoJogo(armazenamento);
    afirmarIgual(chaves.length, 1, 'deve persistir uma chave do jogo');
    afirmarIgual(chaves[0].indexOf(PREFIXO_CHAVE), 0, 'chave deve usar o prefixo do contrato');
    const salvo = JSON.parse(armazenamento.dados[chaves[0]]);
    afirmarIgualProfundo(salvo.medio, atualizado, 'dado persistido coincide');
  });

  teste('melhor marca guarda o menor número de tiros válidos', function () {
    const placar = carregarPlacar(criarArmazenamento());
    afirmarIgualProfundo(placar.registrar('facil', true, 30), { vitorias: 1, derrotas: 0, melhor: 30 }, 'primeira vitória');
    afirmarIgualProfundo(placar.registrar('facil', true, 42), { vitorias: 2, derrotas: 0, melhor: 30 }, 'pior marca não substitui');
    afirmarIgualProfundo(placar.registrar('facil', true, 19), { vitorias: 3, derrotas: 0, melhor: 19 }, 'melhor marca substitui');
    [0, -5, 1.5, NaN, Infinity, null, undefined, '12'].forEach(function (invalidos, indice) {
      const registro = placar.registrar('facil', true, invalidos);
      afirmarIgual(registro.vitorias, 4 + indice, 'vitória ainda é contada para ' + formatarValor(invalidos));
      afirmarIgual(registro.melhor, 19, 'tiros inválidos não alteram a melhor marca');
    });
  });

  teste('derrota incrementa derrotas sem alterar vitórias ou melhor marca', function () {
    const placar = carregarPlacar(criarArmazenamento());
    placar.registrar('dificil', true, 21);
    afirmarIgualProfundo(placar.registrar('dificil', false, 33), { vitorias: 1, derrotas: 1, melhor: 21 }, 'após derrota');
    afirmarIgualProfundo(placar.registrar('dificil', false), { vitorias: 1, derrotas: 2, melhor: 21 }, 'derrota sem tiros');
  });

  teste('dificuldades são independentes e valores desconhecidos caem no padrão', function () {
    const placar = carregarPlacar(criarArmazenamento());
    placar.registrar('facil', true, 40);
    placar.registrar('dificil', false);
    afirmarIgualProfundo(placar.obter('facil'), { vitorias: 1, derrotas: 0, melhor: 40 }, 'fácil');
    afirmarIgualProfundo(placar.obter('medio'), REGISTRO_ZERADO, 'médio intacto');
    afirmarIgualProfundo(placar.obter('dificil'), { vitorias: 0, derrotas: 1, melhor: null }, 'difícil');
    const registro = placar.registrar('impossivel', true, 15);
    afirmarIgualProfundo(registro, { vitorias: 1, derrotas: 0, melhor: 15 }, 'dificuldade inválida usa padrão');
    afirmarIgualProfundo(placar.obter('medio'), registro, 'padrão é médio');
    afirmarIgualProfundo(placar.obter(), registro, 'dificuldade omitida usa padrão');
  });

  teste('obter e registrar devolvem sempre cópias independentes', function () {
    const armazenamento = criarArmazenamento();
    const placar = carregarPlacar(armazenamento);
    const primeiro = placar.obter('medio');
    primeiro.vitorias = 99;
    primeiro.melhor = 1;
    afirmarIgualProfundo(placar.obter('medio'), REGISTRO_ZERADO, 'alterar obter não muda o placar');
    const segundo = placar.registrar('medio', true, 18);
    segundo.vitorias = 77;
    segundo.derrotas = 55;
    segundo.melhor = 3;
    afirmarIgualProfundo(placar.obter('medio'), { vitorias: 1, derrotas: 0, melhor: 18 }, 'alterar registrar não muda o placar');
    const terceiro = placar.obter('medio');
    terceiro.melhor = 2;
    afirmarIgualProfundo(placar.obter('medio'), { vitorias: 1, derrotas: 0, melhor: 18 }, 'segunda cópia também é independente');
    const chave = chavesDoJogo(armazenamento)[0];
    afirmarIgual(JSON.parse(armazenamento.dados[chave]).medio.vitorias, 1, 'armazenamento preservado');
  });

  teste('placar persiste entre recargas do módulo', function () {
    const armazenamento = criarArmazenamento();
    const primeiro = carregarPlacar(armazenamento);
    primeiro.registrar('facil', true, 28);
    primeiro.registrar('medio', false);
    primeiro.registrar('dificil', true, 16);
    const segundo = carregarPlacar(armazenamento);
    afirmarIgualProfundo(segundo.obter('facil'), { vitorias: 1, derrotas: 0, melhor: 28 }, 'fácil recarregado');
    afirmarIgualProfundo(segundo.obter('medio'), { vitorias: 0, derrotas: 1, melhor: null }, 'médio recarregado');
    afirmarIgualProfundo(segundo.obter('dificil'), { vitorias: 1, derrotas: 0, melhor: 16 }, 'difícil recarregado');
  });

  teste('zerar limpa todas as dificuldades e o armazenamento', function () {
    const armazenamento = criarArmazenamento();
    const placar = carregarPlacar(armazenamento);
    DIFICULDADES.forEach(function (dificuldade) {
      placar.registrar(dificuldade, true, 20);
    });
    placar.zerar();
    DIFICULDADES.forEach(function (dificuldade) {
      afirmarIgualProfundo(placar.obter(dificuldade), REGISTRO_ZERADO, 'zerado de ' + dificuldade);
    });
    afirmarIgual(chavesDoJogo(armazenamento).length, 0, 'chave removida do armazenamento');
    const recarregado = carregarPlacar(armazenamento);
    afirmarIgualProfundo(recarregado.obter('facil'), REGISTRO_ZERADO, 'zerado persiste após recarga');
  });

  teste('funciona em memória quando localStorage está ausente', function () {
    const placar = carregarPlacar(undefined);
    afirmarIgualProfundo(placar.obter('medio'), REGISTRO_ZERADO, 'inicial sem armazenamento');
    afirmarIgualProfundo(placar.registrar('medio', true, 22), { vitorias: 1, derrotas: 0, melhor: 22 }, 'registro sem armazenamento');
    afirmarIgualProfundo(placar.obter('medio'), { vitorias: 1, derrotas: 0, melhor: 22 }, 'leitura em memória');
    placar.zerar();
    afirmarIgualProfundo(placar.obter('medio'), REGISTRO_ZERADO, 'zerar sem armazenamento');
    const semMetodos = carregarPlacar({});
    afirmarIgualProfundo(semMetodos.registrar('facil', false), { vitorias: 0, derrotas: 1, melhor: null }, 'objeto localStorage sem métodos');
  });

  teste('funciona em memória quando localStorage lança erro', function () {
    const placar = carregarPlacar(criarArmazenamentoComErro());
    afirmarIgualProfundo(placar.obter('dificil'), REGISTRO_ZERADO, 'leitura não lança');
    afirmarIgualProfundo(placar.registrar('dificil', true, 17), { vitorias: 1, derrotas: 0, melhor: 17 }, 'escrita não lança');
    afirmarIgualProfundo(placar.registrar('dificil', false), { vitorias: 1, derrotas: 1, melhor: 17 }, 'segunda escrita não lança');
    afirmarIgualProfundo(placar.obter('dificil'), { vitorias: 1, derrotas: 1, melhor: 17 }, 'estado mantido em memória');
    placar.zerar();
    afirmarIgualProfundo(placar.obter('dificil'), REGISTRO_ZERADO, 'zerar não lança');
  });

  teste('ignora JSON corrompido no armazenamento sem lançar erro', function () {
    const corrompidos = ['{invalido', 'null', '[]', '"texto"', '123', 'true', '{"facil": 42}'];
    corrompidos.forEach(function (conteudo) {
      const armazenamento = criarArmazenamento();
      const chave = PREFIXO_CHAVE + 'placar';
      armazenamento.dados[chave] = conteudo;
      const placar = carregarPlacar(armazenamento);
      DIFICULDADES.forEach(function (dificuldade) {
        afirmarIgualProfundo(placar.obter(dificuldade), REGISTRO_ZERADO, 'dado corrompido ' + conteudo + ' em ' + dificuldade);
      });
      afirmarIgualProfundo(
        placar.registrar('medio', true, 26),
        { vitorias: 1, derrotas: 0, melhor: 26 },
        'registro após corrupção ' + conteudo
      );
      const salvo = JSON.parse(armazenamento.dados[chave]);
      afirmarIgualProfundo(salvo.medio, { vitorias: 1, derrotas: 0, melhor: 26 }, 'dado válido substitui o corrompido');
    });
  });

  teste('sanitiza campos inválidos sem contaminar o placar', function () {
    const armazenamento = criarArmazenamento();
    armazenamento.dados[PREFIXO_CHAVE + 'placar'] = JSON.stringify({
      facil: { vitorias: 'muitas', derrotas: -4, melhor: 'rapido' },
      medio: { vitorias: 3, derrotas: 2, melhor: 0 },
      dificil: { vitorias: 1.5, derrotas: 4, melhor: -9 }
    });
    const placar = carregarPlacar(armazenamento);
    afirmarIgualProfundo(placar.obter('facil'), REGISTRO_ZERADO, 'campos não numéricos zerados');
    afirmarIgualProfundo(placar.obter('medio'), { vitorias: 3, derrotas: 2, melhor: null }, 'melhor zero vira null');
    afirmarIgualProfundo(placar.obter('dificil'), { vitorias: 0, derrotas: 4, melhor: null }, 'fracionário e melhor negativo sanitizados');
    afirmarIgualProfundo(placar.registrar('medio', true, 12), { vitorias: 4, derrotas: 2, melhor: 12 }, 'registro válido após sanitização');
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
   * Escreve uma linha na saída de terminal.
   * @param {string} linha Texto da linha.
   */
  function escreverSaida(linha) {
    if (typeof process !== 'undefined' && process.stdout && typeof process.stdout.write === 'function') {
      process.stdout.write(linha + '\n');
    }
  }

  /**
   * Reporta os resultados no terminal e define o código de saída para CI.
   * @param {Array<{nome: string, passou: boolean, erro: string}>} resultados Resultados.
   */
  function reportar(resultados) {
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
    escreverSaida('');
    if (falharam === 0) {
      escreverSaida('Resumo: todos os ' + total + ' testes passaram.');
    } else {
      escreverSaida('Resumo: ' + (total - falharam) + ' de ' + total + ' testes passaram; ' + falharam + ' falharam.');
    }
    if (typeof process !== 'undefined' && process.versions && process.versions.node) {
      process.exitCode = falharam > 0 ? 1 : 0;
    }
  }

  reportar(executarTestes());
})();
