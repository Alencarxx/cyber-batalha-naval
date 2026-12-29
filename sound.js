(function (janela) {
  'use strict';

  const CHAVE_ARMAZENAMENTO = 'cyber-batalha-naval:mudo';
  const VALOR_MUDO = '1';
  const VALOR_ATIVO = '0';
  const CHAVE_MUSICA = 'cyber-batalha-naval:musica';
  const VALOR_MUSICA_LIGADA = '1';
  const VALOR_MUSICA_DESLIGADA = '0';
  const VOLUME_MESTRE = 0.24;
  const VOLUME_MUSICA = 0.14;
  const SILENCIO = 0.0001;
  const FREQUENCIA_MINIMA = 20;
  const ATAQUE_PADRAO = 0.008;
  const MARGEM_ENCERRAMENTO = 0.03;
  const CONSTANTE_SUAVIZACAO = 0.02;
  const DURACAO_BUFFER_RUIDO = 1;
  const TAXA_AMOSTRAGEM_PADRAO = 44100;
  const ESCALA_RUIDO = 2;
  const DESLOCAMENTO_RUIDO = 1;

  // Agenda musical: lookahead sobre o relógio do AudioContext, sem timers para as notas.
  const INTERVALO_AGENDAMENTO_MS = 40;
  const JANELA_LOOKAHEAD = 0.16;
  const MARGEM_INICIO = 0.08;
  const FADE_ENTRADA = 0.12;
  const FADE_SAIDA = 0.04;
  const BPM = 96;
  const PASSOS_POR_COMPASSO = 16;
  const COMPASSOS = 4;
  const TOTAL_PASSOS = PASSOS_POR_COMPASSO * COMPASSOS;
  const DURACAO_PASSO = 60 / BPM / 4;
  const DURACAO_PAD = DURACAO_PASSO * PASSOS_POR_COMPASSO;
  const DURACAO_BAIXO = DURACAO_PASSO * 1.6;
  const DURACAO_ARPEJO = DURACAO_PASSO * 1.3;
  const DURACAO_KICK = 0.16;
  const ATAQUE_PAD = 0.3;
  const ATAQUE_BAIXO = 0.012;
  const ATAQUE_ARPEJO = 0.008;
  const ATAQUE_KICK = 0.004;
  const VOLUME_PAD = 0.05;
  const VOLUME_BAIXO = 0.18;
  const VOLUME_ARPEJO = 0.09;
  const VOLUME_KICK = 0.22;
  const CORTE_BAIXO = 420;
  const CORTE_PAD = 1200;
  const KICK_INICIAL = 110;
  const KICK_FINAL = 46;
  const FREQUENCIA_REFERENCIA = 440;
  const NOTA_REFERENCIA = 69;
  const SEMITONOS_POR_OITAVA = 12;
  const OITAVA = 12;
  const PASSO_OITAVA_BAIXO = 6;
  const PASSO_OITAVA_ALTA = 14;

  /** Progressão synthwave: Am - F - C - G (notas MIDI). */
  const ACORDES = Object.freeze([
    Object.freeze({ baixo: 45, notas: Object.freeze([57, 60, 64, 69]) }),
    Object.freeze({ baixo: 41, notas: Object.freeze([53, 57, 60, 65]) }),
    Object.freeze({ baixo: 48, notas: Object.freeze([60, 64, 67, 72]) }),
    Object.freeze({ baixo: 43, notas: Object.freeze([55, 59, 62, 67]) })
  ]);

  const ConstrutorAudio = janela.AudioContext || janela.webkitAudioContext || null;

  let contexto = null;
  let mestre = null;
  let bufferRuido = null;
  let noMusica = null;
  let mudo = lerMudo();
  let musicaLigada = lerMusica();
  let temporizador = null;
  let proximoTempo = null;
  let proximoPasso = 0;
  const fontesAtivas = new Set();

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
   * Lê a preferência da música de fundo (ligada por padrão).
   * @returns {boolean} `true` quando a música está habilitada.
   */
  function lerMusica() {
    try {
      return janela.localStorage.getItem(CHAVE_MUSICA) !== VALOR_MUSICA_DESLIGADA;
    } catch (erro) {
      return true;
    }
  }

  /**
   * Persiste a preferência da música de fundo, ignorando armazenamento indisponível.
   * @param {boolean} valor Novo estado da música.
   */
  function salvarMusica(valor) {
    try {
      janela.localStorage.setItem(CHAVE_MUSICA, valor ? VALOR_MUSICA_LIGADA : VALOR_MUSICA_DESLIGADA);
    } catch (erro) {
      // Armazenamento indisponível: mantém apenas em memória.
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
   * Converte uma nota MIDI em frequência em hertz.
   * @param {number} nota Número MIDI da nota.
   * @returns {number} Frequência correspondente.
   */
  function frequenciaMidi(nota) {
    return FREQUENCIA_REFERENCIA * Math.pow(2, (nota - NOTA_REFERENCIA) / SEMITONOS_POR_OITAVA);
  }

  /**
   * Informa se a aba do navegador está oculta.
   * @returns {boolean} `true` quando a página não está visível.
   */
  function abaOculta() {
    try {
      return Boolean(janela.document && (janela.document.hidden ||
        janela.document.visibilityState === 'hidden'));
    } catch (erro) {
      return false;
    }
  }

  /**
   * Libera os nós de uma fonte musical assim que ela termina.
   * @param {{fonte: AudioScheduledSourceNode, nos: Array<AudioNode>, encerrando: boolean}} entrada Fonte ativa.
   */
  function liberarFonte(entrada) {
    if (!fontesAtivas.delete(entrada)) {
      return;
    }
    entrada.nos.forEach(function (no) {
      try {
        no.disconnect();
      } catch (erro) {
        // Nó já desconectado: nada a fazer.
      }
    });
  }

  /**
   * Registra uma fonte musical para controle de parada e limpeza.
   * @param {AudioScheduledSourceNode} fonte Oscilador agendado.
   * @param {Array<AudioNode>} nos Nós pertencentes à voz.
   */
  function registrarFonte(fonte, nos) {
    const entrada = { fonte: fonte, nos: nos, encerrando: false };
    fontesAtivas.add(entrada);
    fonte.onended = function () {
      liberarFonte(entrada);
    };
  }

  /**
   * Agenda uma voz da música no ganho dedicado, com envelope suave.
   * @param {Object} opcoes Configuração da voz.
   * @param {string} opcoes.tipo Forma de onda do oscilador.
   * @param {number} opcoes.frequencia Frequência inicial em hertz.
   * @param {number} [opcoes.frequenciaFinal] Frequência final em hertz.
   * @param {number} opcoes.inicio Instante absoluto no relógio do AudioContext.
   * @param {number} opcoes.duracao Duração da voz em segundos.
   * @param {number} opcoes.volume Pico do ganho da voz.
   * @param {number} opcoes.ataque Tempo de ataque em segundos.
   * @param {number} [opcoes.filtro] Corte do filtro lowpass em hertz.
   */
  function agendarVoz(opcoes) {
    const inicio = opcoes.inicio;
    const duracao = opcoes.duracao;
    const ataque = opcoes.ataque;
    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();
    const nos = [oscilador];

    oscilador.type = opcoes.tipo;
    oscilador.frequency.setValueAtTime(opcoes.frequencia, inicio);
    if (opcoes.frequenciaFinal) {
      oscilador.frequency.exponentialRampToValueAtTime(
        Math.max(opcoes.frequenciaFinal, FREQUENCIA_MINIMA),
        inicio + duracao
      );
    }

    if (opcoes.filtro) {
      const filtro = contexto.createBiquadFilter();
      filtro.type = 'lowpass';
      filtro.frequency.setValueAtTime(opcoes.filtro, inicio);
      oscilador.connect(filtro);
      nos.push(filtro);
      filtro.connect(ganho);
    } else {
      oscilador.connect(ganho);
    }
    nos.push(ganho);

    ganho.gain.setValueAtTime(SILENCIO, inicio);
    ganho.gain.linearRampToValueAtTime(opcoes.volume, inicio + ataque);
    const fimSustentacao = inicio + Math.max(ataque, duracao - ataque);
    ganho.gain.setValueAtTime(opcoes.volume, fimSustentacao);
    ganho.gain.exponentialRampToValueAtTime(SILENCIO, inicio + duracao);

    ganho.connect(noMusica);
    oscilador.start(inicio);
    oscilador.stop(inicio + duracao + MARGEM_ENCERRAMENTO);
    registrarFonte(oscilador, nos);
  }

  /**
   * Agenda os instrumentos de um passo do loop synthwave.
   * @param {number} passo Índice do passo no loop (0 a TOTAL_PASSOS - 1).
   * @param {number} inicio Instante absoluto no relógio do AudioContext.
   */
  function agendarPasso(passo, inicio) {
    const acorde = ACORDES[Math.floor(passo / PASSOS_POR_COMPASSO)];
    const posicao = passo % PASSOS_POR_COMPASSO;

    if (posicao === 0) {
      acorde.notas.slice(0, 3).forEach(function (nota) {
        agendarVoz({
          tipo: 'triangle',
          frequencia: frequenciaMidi(nota),
          inicio: inicio,
          duracao: DURACAO_PAD,
          volume: VOLUME_PAD,
          ataque: ATAQUE_PAD,
          filtro: CORTE_PAD
        });
      });
    }
    if (posicao % 2 === 0) {
      const oitava = posicao === PASSO_OITAVA_BAIXO || posicao === PASSO_OITAVA_ALTA ? OITAVA : 0;
      agendarVoz({
        tipo: 'sawtooth',
        frequencia: frequenciaMidi(acorde.baixo + oitava),
        inicio: inicio,
        duracao: DURACAO_BAIXO,
        volume: VOLUME_BAIXO,
        ataque: ATAQUE_BAIXO,
        filtro: CORTE_BAIXO
      });
    } else {
      const nota = acorde.notas[Math.floor(posicao / 2) % acorde.notas.length];
      agendarVoz({
        tipo: 'triangle',
        frequencia: frequenciaMidi(nota),
        inicio: inicio,
        duracao: DURACAO_ARPEJO,
        volume: VOLUME_ARPEJO,
        ataque: ATAQUE_ARPEJO
      });
    }
    if (posicao % 4 === 0) {
      agendarVoz({
        tipo: 'sine',
        frequencia: KICK_INICIAL,
        frequenciaFinal: KICK_FINAL,
        inicio: inicio,
        duracao: DURACAO_KICK,
        volume: VOLUME_KICK,
        ataque: ATAQUE_KICK
      });
    }
  }

  /**
   * Preenche a janela de lookahead com os próximos passos, ancorada no AudioContext.
   * Se o relógio avançou além do previsto, reancora sem acumular notas atrasadas.
   */
  function agendarPassos() {
    if (!contexto || contexto.state !== 'running' || !musicaLigada || mudo || abaOculta()) {
      sincronizarMusica();
      return;
    }
    const agora = contexto.currentTime;
    if (proximoTempo === null || proximoTempo < agora) {
      proximoTempo = agora + MARGEM_INICIO;
    }
    while (proximoTempo < agora + JANELA_LOOKAHEAD) {
      agendarPasso(proximoPasso, proximoTempo);
      proximoPasso = (proximoPasso + 1) % TOTAL_PASSOS;
      proximoTempo += DURACAO_PASSO;
    }
  }

  /**
   * Força a parada imediata de fontes que ainda estão fadeando de uma pausa anterior.
   */
  function limparFontesEncerrando() {
    fontesAtivas.forEach(function (entrada) {
      if (entrada.encerrando) {
        try {
          entrada.fonte.stop();
        } catch (erro) {
          // Fonte já interrompida.
        }
        liberarFonte(entrada);
      }
    });
  }

  /**
   * Inicia o agendamento da música, de forma idempotente.
   */
  function iniciarAgendamento() {
    if (temporizador !== null || !contexto || !noMusica || contexto.state !== 'running') {
      return;
    }
    limparFontesEncerrando();
    const agora = contexto.currentTime;
    noMusica.gain.cancelScheduledValues(agora);
    noMusica.gain.setValueAtTime(noMusica.gain.value, agora);
    noMusica.gain.linearRampToValueAtTime(VOLUME_MUSICA, agora + FADE_ENTRADA);
    proximoTempo = agora + MARGEM_INICIO;
    proximoPasso = 0;
    agendarPassos();
    if (temporizador === null && contexto && contexto.state === 'running' &&
        musicaLigada && !mudo && !abaOculta()) {
      temporizador = janela.setInterval(agendarPassos, INTERVALO_AGENDAMENTO_MS);
    }
  }

  /**
   * Interrompe o agendamento e desliga as fontes musicais com fade curto.
   */
  function pararAgendamento() {
    if (temporizador !== null) {
      janela.clearInterval(temporizador);
      temporizador = null;
    }
    proximoTempo = null;
    if (!contexto || !noMusica) {
      return;
    }
    const agora = contexto.currentTime;
    const fim = agora + FADE_SAIDA;
    try {
      noMusica.gain.cancelScheduledValues(agora);
      noMusica.gain.setValueAtTime(noMusica.gain.value, agora);
      noMusica.gain.linearRampToValueAtTime(0, fim);
    } catch (erro) {
      // Contexto fechado: as fontes ainda serão liberadas abaixo.
    }
    fontesAtivas.forEach(function (entrada) {
      if (entrada.encerrando) {
        return;
      }
      entrada.encerrando = true;
      try {
        entrada.fonte.stop(fim);
      } catch (erro) {
        // A fonte já tinha parado antes do fade.
      }
    });
  }

  /**
   * Sincroniza a música com desbloqueio, mudo, preferência e visibilidade da aba.
   */
  function sincronizarMusica() {
    const deveTocar = Boolean(
      contexto && noMusica && contexto.state === 'running' &&
      musicaLigada && !mudo && !abaOculta()
    );
    if (deveTocar) {
      iniciarAgendamento();
    } else {
      pararAgendamento();
    }
  }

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
        noMusica = contexto.createGain();
        noMusica.gain.value = 0;
        noMusica.connect(mestre);
        if (typeof contexto.addEventListener === 'function') {
          contexto.addEventListener('statechange', sincronizarMusica);
        }
      }
      if (contexto.state === 'suspended') {
        const tentativa = contexto.resume();
        if (tentativa && typeof tentativa.then === 'function') {
          tentativa.then(sincronizarMusica, function () {});
        }
      }
      sincronizarMusica();
      return true;
    } catch (erro) {
      pararAgendamento();
      contexto = null;
      mestre = null;
      bufferRuido = null;
      noMusica = null;
      fontesAtivas.clear();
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
   * Aplica o estado de mudo ao ganho mestre (silenciando efeitos e música).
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
    sincronizarMusica();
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

  /**
   * Alterna a música de fundo e persiste a preferência.
   * @returns {boolean} `true` quando a música ficou ligada após a troca.
   */
  function alternarMusica() {
    musicaLigada = !musicaLigada;
    salvarMusica(musicaLigada);
    sincronizarMusica();
    return musicaLigada;
  }

  /**
   * Informa se a música de fundo está habilitada (ligada por padrão).
   * @returns {boolean} `true` quando a música está ligada.
   */
  function musicaEstaLigada() {
    return musicaLigada;
  }

  try {
    if (janela.document && typeof janela.document.addEventListener === 'function') {
      janela.document.addEventListener('visibilitychange', sincronizarMusica);
    }
  } catch (erro) {
    // Sem documento observável: a música segue o estado do contexto de áudio.
  }

  janela.GameSound = Object.freeze({
    desbloquear: desbloquear,
    disponivel: disponivel,
    tocar: tocar,
    definirMudo: definirMudo,
    alternarMudo: alternarMudo,
    estaMudo: estaMudo,
    alternarMusica: alternarMusica,
    musicaEstaLigada: musicaEstaLigada
  });
}(window));
