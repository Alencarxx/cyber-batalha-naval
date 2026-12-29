(function (janela) {
  'use strict';

  const CHAVE_ARMAZENAMENTO = 'cyber-batalha-naval:mudo';
  const VALOR_MUDO = '1';
  const VALOR_ATIVO = '0';
  const VOLUME_MESTRE = 0.24;
  const SILENCIO = 0.0001;
  const FREQUENCIA_MINIMA = 20;
  const ATAQUE_PADRAO = 0.008;
  const MARGEM_ENCERRAMENTO = 0.03;
  const CONSTANTE_SUAVIZACAO = 0.02;
  const DURACAO_BUFFER_RUIDO = 1;
  const TAXA_AMOSTRAGEM_PADRAO = 44100;
  const ESCALA_RUIDO = 2;
  const DESLOCAMENTO_RUIDO = 1;

  const ConstrutorAudio = janela.AudioContext || janela.webkitAudioContext || null;

  let contexto = null;
  let mestre = null;
  let bufferRuido = null;
  let mudo = lerMudo();

  /**
   * Lê a preferência de mudo do armazenamento local.
   * @returns {boolean} `true` quando o som está silenciado.
   */
  function lerMudo() {
    try {
      return janela.localStorage.getItem(CHAVE_ARMAZENAMENTO) === VALOR_MUDO;
    } catch (erro) {
      return false;
    }
  }

  /**
   * Persiste a preferência de mudo, ignorando armazenamento indisponível.
   * @param {boolean} valor Novo estado de mudo.
   */
  function salvarMudo(valor) {
    try {
      janela.localStorage.setItem(CHAVE_ARMAZENAMENTO, valor ? VALOR_MUDO : VALOR_ATIVO);
    } catch (erro) {
      // Armazenamento indisponível (modo privado ou file:// restrito): mantém apenas em memória.
    }
  }

  /**
   * Cria um buffer de ruído branco reutilizado pelos efeitos.
   * @param {AudioContext} ctx Contexto de áudio ativo.
   * @returns {AudioBuffer} Buffer de ruído com um segundo de duração.
   */
  function criarBufferRuido(ctx) {
    const taxa = ctx.sampleRate || TAXA_AMOSTRAGEM_PADRAO;
    const quadros = Math.floor(taxa * DURACAO_BUFFER_RUIDO);
    const buffer = ctx.createBuffer(1, quadros, taxa);
    const dados = buffer.getChannelData(0);
    for (let i = 0; i < quadros; i += 1) {
      dados[i] = (Math.random() * ESCALA_RUIDO) - DESLOCAMENTO_RUIDO;
    }
    return buffer;
  }

  /**
   * Agenda um oscilador com envelope de ataque e decaimento exponencial.
   * @param {Object} opcoes Configuração do tom.
   * @param {string} opcoes.tipo Forma de onda (`sine`, `square`, `sawtooth`, `triangle`).
   * @param {number} opcoes.frequenciaInicial Frequência inicial em hertz.
   * @param {number} [opcoes.frequenciaFinal] Frequência final do deslize.
   * @param {number} [opcoes.inicio] Atraso em segundos a partir de agora.
   * @param {number} opcoes.duracao Duração total em segundos.
   * @param {number} opcoes.volume Pico do ganho.
   * @param {number} [opcoes.ataque] Tempo de ataque em segundos.
   */
  function tocarTom(opcoes) {
    const inicio = contexto.currentTime + (opcoes.inicio || 0);
    const duracao = opcoes.duracao;
    const ataque = opcoes.ataque || ATAQUE_PADRAO;
    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();

    oscilador.type = opcoes.tipo;
    oscilador.frequency.setValueAtTime(opcoes.frequenciaInicial, inicio);
    if (opcoes.frequenciaFinal) {
      oscilador.frequency.exponentialRampToValueAtTime(
        Math.max(opcoes.frequenciaFinal, FREQUENCIA_MINIMA),
        inicio + duracao
      );
    }

    ganho.gain.setValueAtTime(SILENCIO, inicio);
    ganho.gain.exponentialRampToValueAtTime(opcoes.volume, inicio + ataque);
    ganho.gain.exponentialRampToValueAtTime(SILENCIO, inicio + duracao);

    oscilador.connect(ganho);
    ganho.connect(mestre);
    oscilador.start(inicio);
    oscilador.stop(inicio + duracao + MARGEM_ENCERRAMENTO);
  }

  /**
   * Agenda uma rajada de ruído filtrado com envelope de ataque e decaimento.
   * @param {Object} opcoes Configuração do ruído.
   * @param {string} opcoes.tipoFiltro Tipo do filtro biquad (`lowpass`, `bandpass`, `highpass`).
   * @param {number} opcoes.frequenciaInicial Frequência inicial do filtro em hertz.
   * @param {number} [opcoes.frequenciaFinal] Frequência final do filtro em hertz.
   * @param {number} [opcoes.q] Fator de qualidade do filtro.
   * @param {number} [opcoes.inicio] Atraso em segundos a partir de agora.
   * @param {number} opcoes.duracao Duração total em segundos.
   * @param {number} opcoes.volume Pico do ganho.
   * @param {number} [opcoes.ataque] Tempo de ataque em segundos.
   */
  function tocarRuido(opcoes) {
    const inicio = contexto.currentTime + (opcoes.inicio || 0);
    const duracao = opcoes.duracao;
    const ataque = opcoes.ataque || ATAQUE_PADRAO;
    const fonte = contexto.createBufferSource();
    const filtro = contexto.createBiquadFilter();
    const ganho = contexto.createGain();

    fonte.buffer = bufferRuido;
    fonte.loop = true;
    filtro.type = opcoes.tipoFiltro;
    filtro.frequency.setValueAtTime(opcoes.frequenciaInicial, inicio);
    if (opcoes.frequenciaFinal) {
      filtro.frequency.exponentialRampToValueAtTime(
        Math.max(opcoes.frequenciaFinal, FREQUENCIA_MINIMA),
        inicio + duracao
      );
    }
    if (opcoes.q) {
      filtro.Q.setValueAtTime(opcoes.q, inicio);
    }

    ganho.gain.setValueAtTime(SILENCIO, inicio);
    ganho.gain.exponentialRampToValueAtTime(opcoes.volume, inicio + ataque);
    ganho.gain.exponentialRampToValueAtTime(SILENCIO, inicio + duracao);

    fonte.connect(filtro);
    filtro.connect(ganho);
    ganho.connect(mestre);
    fonte.start(inicio);
    fonte.stop(inicio + duracao + MARGEM_ENCERRAMENTO);
  }

  const EFEITOS = Object.freeze({
    /** Disparo de laser curto e descendente. */
    disparo: function () {
      tocarTom({ tipo: 'sawtooth', frequenciaInicial: 940, frequenciaFinal: 170, duracao: 0.2, volume: 0.5, ataque: 0.006 });
      tocarTom({ tipo: 'square', frequenciaInicial: 1420, frequenciaFinal: 260, duracao: 0.13, volume: 0.15, ataque: 0.004 });
      tocarRuido({ tipoFiltro: 'bandpass', frequenciaInicial: 2600, frequenciaFinal: 900, q: 1.2, duracao: 0.09, volume: 0.22, ataque: 0.004 });
    },

    /** Explosão seca de acerto. */
    acerto: function () {
      tocarTom({ tipo: 'sine', frequenciaInicial: 190, frequenciaFinal: 45, duracao: 0.42, volume: 0.8, ataque: 0.004 });
      tocarTom({ tipo: 'triangle', frequenciaInicial: 520, frequenciaFinal: 120, duracao: 0.14, volume: 0.22, ataque: 0.004 });
      tocarRuido({ tipoFiltro: 'lowpass', frequenciaInicial: 1800, frequenciaFinal: 180, q: 0.7, duracao: 0.38, volume: 0.5, ataque: 0.004 });
    },

    /** Respingo de tiro na água. */
    agua: function () {
      tocarRuido({ tipoFiltro: 'bandpass', frequenciaInicial: 1500, frequenciaFinal: 420, q: 0.9, duracao: 0.28, volume: 0.46, ataque: 0.012 });
      tocarRuido({ tipoFiltro: 'highpass', frequenciaInicial: 2400, duracao: 0.08, volume: 0.14, ataque: 0.005 });
      tocarTom({ tipo: 'sine', frequenciaInicial: 430, frequenciaFinal: 170, duracao: 0.18, volume: 0.28, ataque: 0.008 });
    },

    /** Explosão dupla e grave de navio afundado. */
    afundou: function () {
      tocarTom({ tipo: 'sine', frequenciaInicial: 150, frequenciaFinal: 32, duracao: 0.78, volume: 0.9, ataque: 0.005 });
      tocarRuido({ tipoFiltro: 'lowpass', frequenciaInicial: 1200, frequenciaFinal: 110, q: 0.6, duracao: 0.72, volume: 0.62, ataque: 0.005 });
      tocarTom({ tipo: 'sine', inicio: 0.17, frequenciaInicial: 100, frequenciaFinal: 28, duracao: 0.62, volume: 0.55, ataque: 0.005 });
      tocarRuido({ tipoFiltro: 'lowpass', inicio: 0.17, frequenciaInicial: 900, frequenciaFinal: 90, q: 0.6, duracao: 0.52, volume: 0.4, ataque: 0.005 });
      tocarTom({ tipo: 'square', inicio: 0.03, frequenciaInicial: 620, frequenciaFinal: 210, duracao: 0.16, volume: 0.12, ataque: 0.004 });
    },

    /** Fanfarra ascendente de vitória. */
    vitoria: function () {
      const notas = [523.25, 659.25, 783.99, 1046.5];
      const intervalo = 0.12;
      notas.forEach(function (frequencia, indice) {
        const inicio = indice * intervalo;
        tocarTom({ tipo: 'triangle', inicio: inicio, frequenciaInicial: frequencia, duracao: 0.34, volume: 0.42, ataque: 0.01 });
        tocarTom({ tipo: 'sine', inicio: inicio, frequenciaInicial: frequencia * 2, duracao: 0.22, volume: 0.12, ataque: 0.01 });
      });
      const inicioFinal = notas.length * intervalo;
      tocarTom({ tipo: 'triangle', inicio: inicioFinal, frequenciaInicial: 1046.5, duracao: 0.8, volume: 0.34, ataque: 0.012 });
      tocarTom({ tipo: 'sine', inicio: inicioFinal, frequenciaInicial: 1318.51, duracao: 0.8, volume: 0.22, ataque: 0.012 });
      tocarTom({ tipo: 'sine', inicio: inicioFinal, frequenciaInicial: 1567.98, duracao: 0.7, volume: 0.14, ataque: 0.012 });
    },

    /** Sequência descendente e grave de derrota. */
    derrota: function () {
      const notas = [392, 329.63, 261.63, 196];
      const intervalo = 0.18;
      notas.forEach(function (frequencia, indice) {
        const inicio = indice * intervalo;
        tocarTom({ tipo: 'triangle', inicio: inicio, frequenciaInicial: frequencia, frequenciaFinal: frequencia * 0.94, duracao: 0.36, volume: 0.38, ataque: 0.015 });
        tocarTom({ tipo: 'sawtooth', inicio: inicio, frequenciaInicial: frequencia / 2, duracao: 0.32, volume: 0.09, ataque: 0.02 });
      });
      tocarTom({ tipo: 'sine', inicio: notas.length * intervalo, frequenciaInicial: 98, frequenciaFinal: 46, duracao: 0.9, volume: 0.5, ataque: 0.02 });
      tocarRuido({ tipoFiltro: 'lowpass', inicio: notas.length * intervalo, frequenciaInicial: 500, frequenciaFinal: 80, q: 0.5, duracao: 0.8, volume: 0.22, ataque: 0.03 });
    }
  });

  /**
   * Cria (ou retoma) o contexto de áudio. Deve ser chamado dentro de um gesto do usuário.
   * @returns {boolean} `true` quando o áudio está disponível e foi desbloqueado.
   */
  function desbloquear() {
    if (typeof ConstrutorAudio !== 'function') {
      return false;
    }
    try {
      if (!contexto) {
        contexto = new ConstrutorAudio();
        mestre = contexto.createGain();
        mestre.gain.value = mudo ? 0 : VOLUME_MESTRE;
        mestre.connect(contexto.destination);
        bufferRuido = criarBufferRuido(contexto);
      }
      if (contexto.state === 'suspended') {
        const tentativa = contexto.resume();
        if (tentativa && typeof tentativa.catch === 'function') {
          tentativa.catch(function () {});
        }
      }
      return true;
    } catch (erro) {
      contexto = null;
      mestre = null;
      bufferRuido = null;
      return false;
    }
  }

  /**
   * Informa se o navegador oferece Web Audio API.
   * @returns {boolean} `true` quando há suporte a `AudioContext`.
   */
  function disponivel() {
    return typeof ConstrutorAudio === 'function';
  }

  /**
   * Reproduz um efeito sintetizado pelo nome.
   * @param {'disparo'|'acerto'|'agua'|'afundou'|'vitoria'|'derrota'} nome Nome do efeito.
   * @returns {boolean} `true` quando o efeito foi disparado.
   */
  function tocar(nome) {
    if (mudo || !contexto || !mestre) {
      return false;
    }
    const efeito = EFEITOS[nome];
    if (typeof efeito !== 'function') {
      return false;
    }
    if (contexto.state !== 'running') {
      return false;
    }
    try {
      efeito();
      return true;
    } catch (erro) {
      return false;
    }
  }

  /**
   * Aplica o estado de mudo ao ganho mestre.
   */
  function aplicarVolume() {
    if (!contexto || !mestre) {
      return;
    }
    try {
      const agora = contexto.currentTime;
      mestre.gain.cancelScheduledValues(agora);
      mestre.gain.setTargetAtTime(mudo ? 0 : VOLUME_MESTRE, agora, CONSTANTE_SUAVIZACAO);
    } catch (erro) {
      // Contexto fechado ou incompatível: o estado de mudo continua valendo em memória.
    }
  }

  /**
   * Define o estado de mudo e o persiste no armazenamento local.
   * @param {boolean} valor `true` para silenciar todos os efeitos.
   * @returns {boolean} Estado de mudo aplicado.
   */
  function definirMudo(valor) {
    mudo = Boolean(valor);
    salvarMudo(mudo);
    aplicarVolume();
    return mudo;
  }

  /**
   * Alterna entre som ligado e mudo.
   * @returns {boolean} Novo estado de mudo.
   */
  function alternarMudo() {
    return definirMudo(!mudo);
  }

  /**
   * Informa o estado atual de mudo.
   * @returns {boolean} `true` quando o som está silenciado.
   */
  function estaMudo() {
    return mudo;
  }

  janela.GameSound = Object.freeze({
    desbloquear: desbloquear,
    disponivel: disponivel,
    tocar: tocar,
    definirMudo: definirMudo,
    alternarMudo: alternarMudo,
    estaMudo: estaMudo
  });
}(window));
