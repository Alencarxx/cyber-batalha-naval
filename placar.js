(function (root) {
  'use strict';

  const CHAVE_PLACAR = 'cyber-batalha-naval:placar';
  const DIFICULDADE_PADRAO = 'medio';
  const DIFICULDADES = Object.freeze(['facil', 'medio', 'dificil']);

  let memoria = criarEstadoVazio();

  /**
   * Cria um registro zerado de vitórias, derrotas e melhor marca.
   * @returns {{vitorias: number, derrotas: number, melhor: number|null}} Registro inicial.
   */
  function criarRegistro() {
    return { vitorias: 0, derrotas: 0, melhor: null };
  }

  /**
   * Cria o placar vazio para todas as dificuldades.
   * @returns {Object} Estado inicial do placar.
   */
  function criarEstadoVazio() {
    return {
      facil: criarRegistro(),
      medio: criarRegistro(),
      dificil: criarRegistro()
    };
  }

  /**
   * Copia um registro para que o chamador não altere o estado interno.
   * @param {{vitorias: number, derrotas: number, melhor: number|null}} registro Registro original.
   * @returns {{vitorias: number, derrotas: number, melhor: number|null}} Cópia do registro.
   */
  function copiarRegistro(registro) {
    return {
      vitorias: registro.vitorias,
      derrotas: registro.derrotas,
      melhor: registro.melhor
    };
  }

  /**
   * Copia o placar completo.
   * @param {Object} estado Estado original.
   * @returns {Object} Cópia do estado.
   */
  function copiarEstado(estado) {
    const copia = criarEstadoVazio();
    DIFICULDADES.forEach(function (dificuldade) {
      copia[dificuldade] = copiarRegistro(estado[dificuldade]);
    });
    return copia;
  }

  /**
   * Converte um valor em contador inteiro não negativo, ou zero se inválido.
   * @param {*} valor Valor lido do armazenamento.
   * @returns {number} Contador seguro.
   */
  function sanitizarContador(valor) {
    return Number.isInteger(valor) && valor >= 0 ? valor : 0;
  }

  /**
   * Converte um valor em melhor marca positiva, ou null se inválida.
   * @param {*} valor Valor lido do armazenamento.
   * @returns {number|null} Melhor marca segura.
   */
  function sanitizarMelhor(valor) {
    return Number.isInteger(valor) && valor > 0 ? valor : null;
  }

  /**
   * Reconstrói um registro ignorando campos corrompidos.
   * @param {*} registro Dado lido do armazenamento.
   * @returns {{vitorias: number, derrotas: number, melhor: number|null}} Registro válido.
   */
  function sanitizarRegistro(registro) {
    if (!registro || typeof registro !== 'object' || Array.isArray(registro)) {
      return criarRegistro();
    }
    return {
      vitorias: sanitizarContador(registro.vitorias),
      derrotas: sanitizarContador(registro.derrotas),
      melhor: sanitizarMelhor(registro.melhor)
    };
  }

  /**
   * Reconstrói o placar completo a partir de dados persistidos, descartando corrupção.
   * @param {*} dados Conteúdo JSON já interpretado.
   * @returns {Object} Placar válido.
   */
  function sanitizarEstado(dados) {
    const estado = criarEstadoVazio();
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
      return estado;
    }
    DIFICULDADES.forEach(function (dificuldade) {
      estado[dificuldade] = sanitizarRegistro(dados[dificuldade]);
    });
    return estado;
  }

  /**
   * Normaliza a dificuldade recebida, usando o padrão para valores desconhecidos.
   * @param {string} dificuldade Nível pedido.
   * @returns {string} Nível válido.
   */
  function normalizarDificuldade(dificuldade) {
    return DIFICULDADES.indexOf(dificuldade) >= 0 ? dificuldade : DIFICULDADE_PADRAO;
  }

  /**
   * Lê o placar persistido, recorrendo à memória quando o armazenamento falta ou falha.
   * @returns {Object} Placar válido.
   */
  function lerEstado() {
    try {
      const armazenamento = root && root.localStorage;
      if (!armazenamento || typeof armazenamento.getItem !== 'function') {
        return memoria;
      }
      const bruto = armazenamento.getItem(CHAVE_PLACAR);
      if (bruto === null || bruto === undefined) {
        return memoria;
      }
      return sanitizarEstado(JSON.parse(bruto));
    } catch (erro) {
      return memoria;
    }
  }

  /**
   * Persiste o placar e atualiza a memória local.
   * @param {Object} estado Placar a salvar.
   */
  function salvarEstado(estado) {
    memoria = copiarEstado(estado);
    try {
      const armazenamento = root && root.localStorage;
      if (armazenamento && typeof armazenamento.setItem === 'function') {
        armazenamento.setItem(CHAVE_PLACAR, JSON.stringify(estado));
      }
    } catch (erro) {
      // Armazenamento indisponível ou cheio: o placar continua apenas em memória.
    }
  }

  /**
   * Consulta o placar de uma dificuldade, sempre devolvendo uma cópia.
   * @param {'facil'|'medio'|'dificil'} [dificuldade] Nível consultado (padrão `medio`).
   * @returns {{vitorias: number, derrotas: number, melhor: number|null}} Placar do nível.
   */
  function obter(dificuldade) {
    const estado = lerEstado();
    return copiarRegistro(estado[normalizarDificuldade(dificuldade)]);
  }

  /**
   * Registra o desfecho de uma partida e devolve o placar atualizado.
   * @param {'facil'|'medio'|'dificil'} [dificuldade] Nível da partida (padrão `medio`).
   * @param {boolean} venceu `true` quando o jogador venceu.
   * @param {number} [tiros] Quantidade de tiros do jogador na vitória.
   * @returns {{vitorias: number, derrotas: number, melhor: number|null}} Placar atualizado.
   */
  function registrar(dificuldade, venceu, tiros) {
    const nivel = normalizarDificuldade(dificuldade);
    const estado = lerEstado();
    const registro = estado[nivel];
    if (venceu) {
      registro.vitorias += 1;
      const valido = Number.isInteger(tiros) && tiros > 0;
      if (valido && (registro.melhor === null || tiros < registro.melhor)) {
        registro.melhor = tiros;
      }
    } else {
      registro.derrotas += 1;
    }
    salvarEstado(estado);
    return copiarRegistro(estado[nivel]);
  }

  /**
   * Zera o placar de todas as dificuldades e remove o registro persistido.
   */
  function zerar() {
    memoria = criarEstadoVazio();
    try {
      const armazenamento = root && root.localStorage;
      if (!armazenamento) {
        return;
      }
      if (typeof armazenamento.removeItem === 'function') {
        armazenamento.removeItem(CHAVE_PLACAR);
      } else if (typeof armazenamento.setItem === 'function') {
        armazenamento.setItem(CHAVE_PLACAR, JSON.stringify(memoria));
      }
    } catch (erro) {
      // Armazenamento indisponível: o zeramento permanece em memória.
    }
  }

  root.GamePlacar = Object.freeze({
    obter: obter,
    registrar: registrar,
    zerar: zerar
  });
})(typeof window !== 'undefined' ? window : globalThis);
