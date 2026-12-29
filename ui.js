(function (janela, documento) {
  'use strict';

  const MOTOR = janela.GameEngine || null;

  const LETRAS_COLUNAS = 'ABCDEFGH';
  const TAMANHO_PADRAO = 8;
  const METODOS_MOTOR = ['novoJogo', 'atirarJogador', 'turnoIA', 'obterEstado'];
  const PORCENTAGEM = 100;
  const GRAUS_POR_RADIANO = 180 / Math.PI;
  const LIMITE_LOG = 40;

  const ATRASO_TIRO = 430;
  const ATRASO_CPU = 900;
  const ATRASO_ENTRE_TURNOS = 460;
  const ATRASO_FIM = 850;
  const ATRASO_MINIMO = 40;
  const VALIDADE_PROJETIL = 1200;
  const DURACAO_EXPLOSAO = 620;
  const DURACAO_AGUA = 720;
  const DURACAO_AFUNDAR = 920;

  const MODO_PREPARACAO = 'preparacao';
  const MODO_BATALHA = 'batalha';

  const DIFICULDADES = Object.freeze(['facil', 'medio', 'dificil']);
  const DIFICULDADE_PADRAO = 'medio';
  const ROTULOS_DIFICULDADE = Object.freeze({
    facil: 'Fácil',
    medio: 'Médio',
    dificil: 'Difícil'
  });

  const CHAVE_DIFICULDADE = 'cyber-batalha-naval:dificuldade';
  const CHAVE_FROTA = 'cyber-batalha-naval:frota';
  const COLUNAS_LISTA_NAVES = 2;

  const SIMBOLOS_LOG = Object.freeze({
    sistema: '»',
    agua: '○',
    acerto: '×',
    afundou: '◆',
    cpu: '▲',
    vitoria: '★',
    derrota: '✖'
  });

  const DESLOCAMENTO_TECLAS = Object.freeze({
    ArrowUp: { dx: 0, dy: -1 },
    ArrowDown: { dx: 0, dy: 1 },
    ArrowLeft: { dx: -1, dy: 0 },
    ArrowRight: { dx: 1, dy: 0 }
  });

  const el = {};
  let estado = null;
  let tamanhoAtual = 0;
  let celulasJogador = [];
  let celulasInimigo = [];
  let focoX = 0;
  let focoY = 0;
  let focoPrepX = 0;
  let focoPrepY = 0;
  let previaX = 0;
  let previaY = 0;
  let previaAtiva = false;
  let ponteiroNoMeuRadar = false;
  let ultimoPonteiroClientX = -1;
  let ultimoPonteiroClientY = -1;
  let modoAtual = MODO_PREPARACAO;
  let dificuldadeAtual = DIFICULDADE_PADRAO;
  let modeloPreparacao = null;
  let itensListaNaves = [];
  let blocosPlacar = [];
  let mensagemPreparacao = '';
  let partidaEmBatalha = false;
  let partidaRegistrada = false;
  let ocupado = false;
  let modalAberto = false;
  let geracao = 0;
  let temporizadorFluxo = null;
  let temporizadoresLimpeza = new Set();

  const movimentoReduzido = typeof janela.matchMedia === 'function'
    ? janela.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  /* ---------- Utilidades ---------- */

  /**
   * Informa se o usuário pediu menos movimento no sistema operacional.
   * @returns {boolean} `true` quando animações devem ser abreviadas.
   */
  function prefereMovimentoReduzido() {
    return Boolean(movimentoReduzido && movimentoReduzido.matches);
  }

  /**
   * Ajusta uma espera para respeitar a preferência de movimento reduzido.
   * @param {number} milissegundos Espera original em milissegundos.
   * @returns {number} Espera efetiva em milissegundos.
   */
  function atraso(milissegundos) {
    return prefereMovimentoReduzido() ? Math.min(milissegundos, ATRASO_MINIMO) : milissegundos;
  }

  /**
   * Converte coordenadas de grade em notação de tabuleiro (ex.: A1).
   * @param {number} x Coluna de 0 a 7.
   * @param {number} y Linha de 0 a 7.
   * @returns {string} Coordenada legível.
   */
  function coordenada(x, y) {
    return (LETRAS_COLUNAS.charAt(x) || '?') + String(y + 1);
  }

  /**
   * Gera a chave interna usada em mapas de células.
   * @param {number} x Coluna.
   * @param {number} y Linha.
   * @returns {string} Chave única da célula.
   */
  function chaveCelula(x, y) {
    return x + ',' + y;
  }

  /**
   * Cria um elemento DOM com classe e texto opcionais, apenas com nós DOM.
   * @param {string} tag Nome da tag a criar.
   * @param {string} [classe] Classes CSS separadas por espaço.
   * @param {string} [texto] Conteúdo textual inicial.
   * @returns {HTMLElement} Elemento criado.
   */
  function criarElemento(tag, classe, texto) {
    const nodo = documento.createElement(tag);
    if (classe) {
      nodo.className = classe;
    }
    if (typeof texto === 'string') {
      nodo.textContent = texto;
    }
    return nodo;
  }

  /**
   * Verifica se um valor é uma dificuldade válida do contrato.
   * @param {*} valor Valor candidato.
   * @returns {boolean} `true` quando é `'facil'`, `'medio'` ou `'dificil'`.
   */
  function ehDificuldadeValida(valor) {
    return DIFICULDADES.indexOf(valor) >= 0;
  }

  /**
   * Normaliza uma dificuldade qualquer para uma das três suportadas.
   * @param {*} valor Valor candidato.
   * @returns {'facil'|'medio'|'dificil'} Dificuldade normalizada (padrão `'medio'`).
   */
  function normalizarDificuldade(valor) {
    return ehDificuldadeValida(valor) ? valor : DIFICULDADE_PADRAO;
  }

  /**
   * Devolve o rótulo em português de uma dificuldade.
   * @param {string} dificuldade Identificador da dificuldade.
   * @returns {string} Nome exibido ao usuário.
   */
  function rotuloDificuldade(dificuldade) {
    return ROTULOS_DIFICULDADE[normalizarDificuldade(dificuldade)];
  }

  /**
   * Formata uma frase curta de contagem com singular e plural corretos.
   * @param {number} quantidade Número inteiro não negativo.
   * @param {string} singular Forma no singular (sem número).
   * @param {string} plural Forma no plural (sem número).
   * @returns {string} Texto formatado.
   */
  function formatarContagem(quantidade, singular, plural) {
    return String(quantidade) + ' ' + (quantidade === 1 ? singular : plural);
  }

  /**
   * Traduz o motivo de recusa do modelo para uma frase curta em português.
   * @param {string} motivo Código do motivo devolvido por `GamePreparacao`.
   * @returns {string} Explicação amigável.
   */
  function descreverMotivoInvalido(motivo) {
    if (motivo === 'sobreposicao') {
      return 'sobrepõe outra nave';
    }
    if (motivo === 'fora_do_tabuleiro') {
      return 'sai do radar';
    }
    if (motivo === 'sem_selecao') {
      return 'nenhuma nave selecionada';
    }
    return 'posição indisponível';
  }

  /* ---------- Armazenamento local ---------- */

  /**
   * Lê uma chave do `localStorage` sem nunca lançar erro.
   * @param {string} chave Chave completa com o prefixo do jogo.
   * @returns {string|null} Valor armazenado ou `null`.
   */
  function lerArmazenamento(chave) {
    try {
      const armazenamento = janela.localStorage;
      if (!armazenamento || typeof armazenamento.getItem !== 'function') {
        return null;
      }
      return armazenamento.getItem(chave);
    } catch (erro) {
      return null;
    }
  }

  /**
   * Grava uma chave no `localStorage` ignorando falhas de armazenamento.
   * @param {string} chave Chave completa com o prefixo do jogo.
   * @param {string} valor Valor a persistir.
   */
  function salvarArmazenamento(chave, valor) {
    try {
      const armazenamento = janela.localStorage;
      if (armazenamento && typeof armazenamento.setItem === 'function') {
        armazenamento.setItem(chave, valor);
      }
    } catch (erro) {
      // Modo privado ou file:// restrito: a preferência vale apenas nesta sessão.
    }
  }

  /**
   * Lê a dificuldade persistida, recorrendo a `'medio'` se ausente ou inválida.
   * @returns {'facil'|'medio'|'dificil'} Dificuldade inicial.
   */
  function lerDificuldadeInicial() {
    return normalizarDificuldade(lerArmazenamento(CHAVE_DIFICULDADE));
  }

  /**
   * Persiste a dificuldade escolhida pelo jogador.
   * @param {string} dificuldade Dificuldade válida.
   */
  function salvarDificuldade(dificuldade) {
    salvarArmazenamento(CHAVE_DIFICULDADE, normalizarDificuldade(dificuldade));
  }

  /**
   * Tenta carregar a última frota válida salva na sessão anterior.
   * @returns {boolean} `true` se uma frota válida foi carregada no modelo.
   */
  function carregarFrotaSalvaNoModelo() {
    if (!modeloPreparacao || typeof modeloPreparacao.carregarFrota !== 'function') {
      return false;
    }
    const bruto = lerArmazenamento(CHAVE_FROTA);
    if (!bruto) {
      return false;
    }
    try {
      const candidata = JSON.parse(bruto);
      return modeloPreparacao.carregarFrota(candidata) === true;
    } catch (erro) {
      return false;
    }
  }

  /**
   * Salva a frota utilizada ao iniciar uma batalha para reaproveitá-la depois.
   * @param {Array<{id: string, x: number, y: number, horizontal: boolean}>} frota Posições válidas.
   */
  function salvarFrotaUsada(frota) {
    try {
      salvarArmazenamento(CHAVE_FROTA, JSON.stringify(frota));
    } catch (erro) {
      // Serialização inesperada: segue apenas em memória.
    }
  }

  /* ---------- Temporizadores ---------- */

  /**
   * Cancela o temporizador do fluxo da partida (tiro, CPU ou fim).
   */
  function cancelarFluxo() {
    if (temporizadorFluxo !== null) {
      janela.clearTimeout(temporizadorFluxo);
      temporizadorFluxo = null;
    }
  }

  /**
   * Agenda uma etapa do fluxo da partida, invalidando-a se a partida for reiniciada.
   * @param {Function} acao Callback a executar.
   * @param {number} milissegundos Espera em milissegundos.
   * @param {number} geracaoEsperada Geração da partida que agendou a etapa.
   */
  function agendarFluxo(acao, milissegundos, geracaoEsperada) {
    cancelarFluxo();
    temporizadorFluxo = janela.setTimeout(function () {
      temporizadorFluxo = null;
      if (geracaoEsperada !== geracao || modoAtual !== MODO_BATALHA) {
        return;
      }
      acao();
    }, milissegundos);
  }

  /**
   * Agenda uma limpeza visual (classe de animação ou projétil) sem bloquear o fluxo.
   * @param {Function} acao Callback de limpeza.
   * @param {number} milissegundos Espera em milissegundos.
   */
  function agendarLimpeza(acao, milissegundos) {
    const id = janela.setTimeout(function () {
      temporizadoresLimpeza.delete(id);
      acao();
    }, milissegundos);
    temporizadoresLimpeza.add(id);
  }

  /**
   * Cancela todas as limpezas visuais pendentes.
   */
  function cancelarLimpezas() {
    temporizadoresLimpeza.forEach(function (id) {
      janela.clearTimeout(id);
    });
    temporizadoresLimpeza.clear();
  }

  /* ---------- Áudio e música ---------- */

  /**
   * Obtém o módulo `GameSound` atual (pode não existir ou estar incompleto).
   * @returns {Object|null} Objeto global de som, ou `null`.
   */
  function obterServicoSom() {
    return janela.GameSound || null;
  }

  /**
   * Toca um efeito sonoro sem nunca interromper o jogo.
   * @param {string} nome Nome do efeito em `GameSound`.
   */
  function tocarSom(nome) {
    const som = obterServicoSom();
    if (!som || typeof som.tocar !== 'function') {
      return;
    }
    try {
      som.tocar(nome);
    } catch (erro) {
      // O jogo continua normalmente mesmo sem áudio.
    }
  }

  /**
   * Desbloqueia o áudio do navegador dentro de um gesto do usuário.
   */
  function desbloquearAudio() {
    const som = obterServicoSom();
    if (!som || typeof som.desbloquear !== 'function') {
      return;
    }
    try {
      som.desbloquear();
    } catch (erro) {
      // Sem Web Audio: segue o jogo.
    }
  }

  /**
   * Verifica se `GameSound` expõe as funções de música da Versão 2.
   * @returns {boolean} `true` quando o botão de música deve aparecer.
   */
  function musicaSuportada() {
    const som = obterServicoSom();
    return Boolean(som) &&
      typeof som.alternarMusica === 'function' &&
      typeof som.musicaEstaLigada === 'function';
  }

  /**
   * Sincroniza o botão "Música" com `GameSound.musicaEstaLigada()`.
   */
  function atualizarBotaoMusica() {
    if (!el.botaoMusica) {
      return;
    }
    const suportado = musicaSuportada();
    el.botaoMusica.hidden = !suportado;
    if (!suportado) {
      return;
    }
    let ligada = true;
    try {
      ligada = Boolean(obterServicoSom().musicaEstaLigada());
    } catch (erro) {
      ligada = true;
    }
    el.botaoMusica.dataset.ligada = ligada ? 'true' : 'false';
    el.botaoMusica.setAttribute('aria-pressed', ligada ? 'true' : 'false');
    if (el.estadoMusica) {
      el.estadoMusica.textContent = ligada ? 'ligada' : 'desligada';
    }
    el.botaoMusica.title = ligada ? 'Desligar música de fundo' : 'Ligar música de fundo';
  }

  /**
   * Alterna a música de fundo e atualiza o botão.
   */
  function aoClicarBotaoMusica() {
    if (!musicaSuportada()) {
      return;
    }
    desbloquearAudio();
    try {
      obterServicoSom().alternarMusica();
    } catch (erro) {
      // Mantém o estado real lido em `musicaEstaLigada()` mesmo se o efeito falhar.
    }
    atualizarBotaoMusica();
  }

  /**
   * Sincroniza o botão de som com o estado exposto por `GameSound`.
   */
  function atualizarBotaoSom() {
    if (!el.botaoSom) {
      return;
    }
    const som = obterServicoSom();
    let suportado = false;
    let mudo = false;
    if (som && typeof som.disponivel === 'function' && typeof som.estaMudo === 'function') {
      try {
        suportado = Boolean(som.disponivel());
        mudo = Boolean(som.estaMudo());
      } catch (erro) {
        suportado = false;
      }
    }
    el.botaoSom.hidden = !suportado;
    if (suportado) {
      el.botaoSom.dataset.mudo = mudo ? 'true' : 'false';
      el.botaoSom.setAttribute('aria-pressed', mudo ? 'true' : 'false');
      el.botaoSom.setAttribute('aria-label', mudo ? 'Ativar efeitos sonoros' : 'Silenciar efeitos sonoros');
      el.rotuloSom.textContent = mudo ? 'Som mudo' : 'Som ligado';
    }
    atualizarBotaoMusica();
  }

  /**
   * Alterna o mudo e atualiza os botões de som e música.
   */
  function aoClicarBotaoSom() {
    const som = obterServicoSom();
    if (!som || typeof som.alternarMudo !== 'function') {
      return;
    }
    desbloquearAudio();
    try {
      som.alternarMudo();
    } catch (erro) {
      // Sem áudio disponível: ignora.
    }
    atualizarBotaoSom();
  }

  /* ---------- Placar por dificuldade ---------- */

  /**
   * Obtém `window.GamePlacar` dinamicamente (ausência ou stub tardio são tolerados).
   * @returns {Object|null} Objeto `GamePlacar` ou `null`.
   */
  function obterPlacarGlobal() {
    return janela.GamePlacar || null;
  }

  /**
   * Converte qualquer retorno em um registro seguro `{ vitorias, derrotas, melhor }`.
   * @param {*} bruto Retorno bruto de `GamePlacar.obter`.
   * @returns {{vitorias: number, derrotas: number, melhor: (number|null)}|null} Registro válido ou `null` se inválido.
   */
  function sanitizarRegistroPlacar(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
      return null;
    }
    const vitorias = Number.isInteger(bruto.vitorias) && bruto.vitorias >= 0 ? bruto.vitorias : 0;
    const derrotas = Number.isInteger(bruto.derrotas) && bruto.derrotas >= 0 ? bruto.derrotas : 0;
    const melhor = Number.isInteger(bruto.melhor) && bruto.melhor > 0 ? bruto.melhor : null;
    return { vitorias: vitorias, derrotas: derrotas, melhor: melhor };
  }

  /**
   * Consulta o placar de uma dificuldade com proteção contra erros e ausência do módulo.
   * @param {'facil'|'medio'|'dificil'} dificuldade Dificuldade consultada.
   * @returns {{vitorias: number, derrotas: number, melhor: (number|null)}|null} Registro ou `null` se indisponível.
   */
  function consultarPlacar(dificuldade) {
    const placar = obterPlacarGlobal();
    if (!placar || typeof placar.obter !== 'function') {
      return null;
    }
    try {
      return sanitizarRegistroPlacar(placar.obter(dificuldade));
    } catch (erro) {
      return null;
    }
  }

  /**
   * Constrói uma instância do bloco visual do placar (reutilizada em todas as atualizações).
   * @param {HTMLElement} raiz Contêiner (`<section>`) que recebe o placar.
   * @param {boolean} ehModal `true` para o bloco do modal de fim de partida.
   */
  function construirBlocoPlacar(raiz, ehModal) {
    if (!raiz) {
      return;
    }
    raiz.textContent = '';
    const sufixo = ehModal ? 'modal' : 'preparacao';

    const cabecalho = criarElemento('div', 'placar__cabecalho');
    const blocoTitulos = criarElemento('div', 'placar__titulos');
    const titulo = criarElemento('h3', 'placar__titulo', 'Placar por dificuldade');
    titulo.id = 'placar-titulo-' + sufixo;
    const subtitulo = criarElemento('p', 'placar__subtitulo');
    subtitulo.id = 'placar-resumo-' + sufixo;
    blocoTitulos.appendChild(titulo);
    blocoTitulos.appendChild(subtitulo);

    const botaoZerar = criarElemento('button', 'botao botao--fantasma placar__zerar', 'Zerar placar');
    botaoZerar.type = 'button';
    botaoZerar.id = 'botao-zerar-placar-' + sufixo;
    botaoZerar.dataset.confirmando = 'false';
    botaoZerar.title = 'Zera as estatísticas das três dificuldades (requer dois cliques)';
    botaoZerar.setAttribute('aria-describedby', subtitulo.id);

    cabecalho.appendChild(blocoTitulos);
    cabecalho.appendChild(botaoZerar);

    const tabela = criarElemento('table', 'placar__tabela');
    tabela.setAttribute('aria-labelledby', titulo.id);

    const thead = criarElemento('thead');
    const trCab = criarElemento('tr');
    const colunas = [
      { texto: 'Dificuldade', titulo: 'Nível de dificuldade da IA' },
      { texto: 'Vitórias', titulo: 'Partidas vencidas' },
      { texto: 'Derrotas', titulo: 'Partidas perdidas' },
      { texto: 'Melhor', titulo: 'Melhor marca: menor número de tiros numa vitória' }
    ];
    colunas.forEach(function (col) {
      const th = criarElemento('th', '', col.texto);
      th.scope = 'col';
      th.title = col.titulo;
      trCab.appendChild(th);
    });
    thead.appendChild(trCab);

    const tbody = criarElemento('tbody');
    const linhas = {};
    const celulas = {};
    DIFICULDADES.forEach(function (dificuldade) {
      const tr = criarElemento('tr', 'placar__linha');
      tr.dataset.dificuldade = dificuldade;
      tr.dataset.ativa = 'false';

      const thLinha = criarElemento('th', '', rotuloDificuldade(dificuldade));
      thLinha.scope = 'row';
      tr.appendChild(thLinha);

      const tdVitorias = criarElemento('td', '', '0');
      tdVitorias.dataset.campo = 'vitorias';
      const tdDerrotas = criarElemento('td', '', '0');
      tdDerrotas.dataset.campo = 'derrotas';
      const tdMelhor = criarElemento('td', '', '—');
      tdMelhor.dataset.campo = 'melhor';

      tr.appendChild(tdVitorias);
      tr.appendChild(tdDerrotas);
      tr.appendChild(tdMelhor);
      tbody.appendChild(tr);

      linhas[dificuldade] = tr;
      celulas[dificuldade] = { vitorias: tdVitorias, derrotas: tdDerrotas, melhor: tdMelhor };
    });
    tabela.appendChild(thead);
    tabela.appendChild(tbody);

    const nota = criarElemento('p', 'placar__nota', 'Melhor = menor nº de tiros numa vitória.');
    const aviso = criarElemento('p', 'placar__aviso');
    aviso.setAttribute('role', 'status');
    aviso.setAttribute('aria-live', 'polite');

    raiz.appendChild(cabecalho);
    raiz.appendChild(tabela);
    raiz.appendChild(nota);
    raiz.appendChild(aviso);
    raiz.removeAttribute('aria-label');
    raiz.setAttribute('aria-labelledby', titulo.id);

    const bloco = {
      raiz: raiz,
      ehModal: ehModal,
      botaoZerar: botaoZerar,
      subtitulo: subtitulo,
      linhas: linhas,
      celulas: celulas,
      aviso: aviso,
      confirmando: false
    };

    botaoZerar.addEventListener('click', function () {
      aoClicarZerarPlacar(bloco);
    });
    botaoZerar.addEventListener('blur', function () {
      if (bloco.confirmando) {
        bloco.confirmando = false;
        atualizarBlocoPlacar(bloco);
      }
    });
    botaoZerar.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape' && bloco.confirmando) {
        evento.preventDefault();
        evento.stopPropagation();
        bloco.confirmando = false;
        atualizarBlocoPlacar(bloco);
      }
    });

    blocosPlacar.push(bloco);
  }

  /**
   * Atualiza textos e destaques de um bloco de placar sem recriar botões (preserva o foco).
   * @param {Object} bloco Objeto de controle do bloco criado em `construirBlocoPlacar`.
   */
  function atualizarBlocoPlacar(bloco) {
    const placar = obterPlacarGlobal();
    const disponivel = Boolean(placar && typeof placar.obter === 'function');
    const podeZerar = disponivel && typeof placar.zerar === 'function';

    bloco.raiz.dataset.disponivel = disponivel ? 'true' : 'false';
    bloco.botaoZerar.disabled = !podeZerar;
    if (!podeZerar) {
      bloco.confirmando = false;
    }
    bloco.botaoZerar.dataset.confirmando = bloco.confirmando ? 'true' : 'false';
    bloco.botaoZerar.textContent = bloco.confirmando ? 'Confirmar zerar?' : 'Zerar placar';
    bloco.aviso.textContent = bloco.confirmando
      ? 'Clique de novo para zerar as três dificuldades (Esc cancela).'
      : '';

    const destaque = bloco.ehModal
      ? normalizarDificuldade(estado && estado.dificuldade ? estado.dificuldade : dificuldadeAtual)
      : dificuldadeAtual;

    if (!disponivel) {
      DIFICULDADES.forEach(function (dificuldade) {
        const ehDestaqueIndisponivel = dificuldade === destaque;
        bloco.celulas[dificuldade].vitorias.textContent = '—';
        bloco.celulas[dificuldade].derrotas.textContent = '—';
        bloco.celulas[dificuldade].melhor.textContent = '—';
        bloco.linhas[dificuldade].classList.toggle('placar__linha--destaque', ehDestaqueIndisponivel);
        bloco.linhas[dificuldade].dataset.ativa = ehDestaqueIndisponivel ? 'true' : 'false';
      });
      bloco.subtitulo.textContent = 'Placar indisponível (módulo placar.js ausente).';
      return;
    }

    let resumoDestaque = null;

    DIFICULDADES.forEach(function (dificuldade) {
      const registro = consultarPlacar(dificuldade);
      const alvo = bloco.celulas[dificuldade];
      if (!registro) {
        alvo.vitorias.textContent = '—';
        alvo.derrotas.textContent = '—';
        alvo.melhor.textContent = '—';
      } else {
        alvo.vitorias.textContent = String(registro.vitorias);
        alvo.derrotas.textContent = String(registro.derrotas);
        alvo.melhor.textContent = registro.melhor === null ? '—' : String(registro.melhor);
      }
      const ehDestaque = dificuldade === destaque;
      bloco.linhas[dificuldade].classList.toggle('placar__linha--destaque', ehDestaque);
      bloco.linhas[dificuldade].dataset.ativa = ehDestaque ? 'true' : 'false';
      if (ehDestaque) {
        resumoDestaque = registro;
      }
    });

    if (resumoDestaque) {
      const textoMelhor = resumoDestaque.melhor === null
        ? 'melhor marca: —'
        : 'melhor marca: ' + formatarContagem(resumoDestaque.melhor, 'tiro', 'tiros');
      bloco.subtitulo.textContent =
        rotuloDificuldade(destaque) + ': ' +
        formatarContagem(resumoDestaque.vitorias, 'vitória', 'vitórias') + ', ' +
        formatarContagem(resumoDestaque.derrotas, 'derrota', 'derrotas') + ', ' +
        textoMelhor + '.';
    } else {
      bloco.subtitulo.textContent = 'Resumo indisponível para ' + rotuloDificuldade(destaque) + '.';
    }
  }

  /**
   * Redesenha os blocos de placar da preparação e do modal de fim.
   */
  function renderizarPlacares() {
    blocosPlacar.forEach(function (bloco) {
      atualizarBlocoPlacar(bloco);
    });
  }

  /**
   * Cancela pedidos de confirmação pendentes em todos os botões de zerar placar.
   */
  function cancelarConfirmacoesZerar() {
    blocosPlacar.forEach(function (bloco) {
      if (bloco.confirmando) {
        bloco.confirmando = false;
        atualizarBlocoPlacar(bloco);
      }
    });
  }

  /**
   * Implementa o zeramento em dois cliques sem diálogo nativo do navegador.
   * @param {Object} bloco Bloco de placar clicado.
   */
  function aoClicarZerarPlacar(bloco) {
    if (bloco.botaoZerar.disabled) {
      return;
    }
    const placar = obterPlacarGlobal();
    if (!placar || typeof placar.zerar !== 'function') {
      return;
    }
    if (!bloco.confirmando) {
      cancelarConfirmacoesZerar();
      bloco.confirmando = true;
      atualizarBlocoPlacar(bloco);
      return;
    }
    bloco.confirmando = false;
    try {
      placar.zerar();
    } catch (erro) {
      // Mesmo se falhar, a tela volta a refletir o que `obter` informa.
    }
    renderizarPlacares();
    blocosPlacar.forEach(function (outro) {
      outro.aviso.textContent = 'Placar zerado.';
    });
  }

  /**
   * Conta os tiros disparados pelo jogador a partir do tabuleiro inimigo.
   * @param {Array<Array<string>>} tabuleiroInimigo Matriz do lado da CPU.
   * @returns {number} Quantidade de células com `'erro'` ou `'acerto'`.
   */
  function contarTirosJogador(tabuleiroInimigo) {
    let tiros = 0;
    if (!Array.isArray(tabuleiroInimigo)) {
      return tiros;
    }
    tabuleiroInimigo.forEach(function (linha) {
      if (!Array.isArray(linha)) {
        return;
      }
      linha.forEach(function (valor) {
        if (valor === 'erro' || valor === 'acerto') {
          tiros += 1;
        }
      });
    });
    return tiros;
  }

  /**
   * Registra no placar a partida encerrada exatamente uma vez; abandono nunca é registrado.
   * @returns {boolean} `true` quando um resultado foi gravado nesta chamada.
   */
  function registrarResultadoSeNecessario() {
    if (!partidaEmBatalha || partidaRegistrada || !MOTOR) {
      return false;
    }
    let estadoMotor = null;
    try {
      estadoMotor = MOTOR.obterEstado();
    } catch (erro) {
      return false;
    }
    if (!estadoMotor || estadoMotor.fase !== 'fim') {
      return false;
    }
    if (estadoMotor.vencedor !== 'jogador' && estadoMotor.vencedor !== 'cpu') {
      return false;
    }

    partidaRegistrada = true;
    partidaEmBatalha = false;
    estado = estadoMotor;

    const dificuldade = normalizarDificuldade(
      estadoMotor.dificuldade ? estadoMotor.dificuldade : dificuldadeAtual
    );
    const venceu = estadoMotor.vencedor === 'jogador';
    const tiros = contarTirosJogador(estadoMotor.cpu && estadoMotor.cpu.tabuleiro);
    const placar = obterPlacarGlobal();

    if (placar && typeof placar.registrar === 'function') {
      try {
        placar.registrar(dificuldade, venceu, tiros);
      } catch (erro) {
        // Falha no placar não pode impedir a exibição do fim de partida.
      }
    }
    renderizarPlacares();
    return true;
  }

  /* ---------- Montagem do tabuleiro ---------- */

  /**
   * Cria os rótulos de eixo e as células (botões) de um tabuleiro.
   * @param {HTMLElement} conteiner Elemento que recebe a grade.
   * @param {number} tamanho Dimensão do tabuleiro.
   * @param {string} lado `'jogador'` (Meu Radar) ou `'inimigo'` (Radar Inimigo).
   * @returns {HTMLElement[][]} Matriz de botões indexada por `[y][x]`.
   */
  function montarTabuleiro(conteiner, tamanho, lado) {
    conteiner.textContent = '';
    const grade = [];
    const ehInimigo = lado === 'inimigo';

    const canto = criarElemento('span', 'rotulo-eixo rotulo-eixo--canto');
    canto.setAttribute('aria-hidden', 'true');
    conteiner.appendChild(canto);

    for (let x = 0; x < tamanho; x += 1) {
      const rotuloColuna = criarElemento('span', 'rotulo-eixo rotulo-eixo--coluna', LETRAS_COLUNAS.charAt(x));
      rotuloColuna.setAttribute('aria-hidden', 'true');
      conteiner.appendChild(rotuloColuna);
    }

    for (let y = 0; y < tamanho; y += 1) {
      const rotuloLinha = criarElemento('span', 'rotulo-eixo rotulo-eixo--linha', String(y + 1));
      rotuloLinha.setAttribute('aria-hidden', 'true');
      conteiner.appendChild(rotuloLinha);
      grade[y] = [];

      for (let x = 0; x < tamanho; x += 1) {
        const botao = documento.createElement('button');
        botao.type = 'button';
        botao.className = ehInimigo ? 'celula celula--desconhecido' : 'celula celula--agua';
        botao.dataset.x = String(x);
        botao.dataset.y = String(y);
        botao.tabIndex = -1;
        botao.disabled = true;

        if (ehInimigo) {
          botao.addEventListener('click', aoClicarCelulaInimiga);
          botao.addEventListener('keydown', aoTeclarCelulaInimiga);
          botao.addEventListener('focus', aoFocarCelulaInimiga);
        } else {
          botao.addEventListener('click', aoClicarCelulaJogadora);
          botao.addEventListener('keydown', aoTeclarCelulaJogadora);
          botao.addEventListener('focus', aoFocarCelulaJogadora);
        }

        conteiner.appendChild(botao);
        grade[y][x] = botao;
      }
    }

    return grade;
  }

  /**
   * Monta os dois tabuleiros de acordo com o tamanho informado.
   * @param {number} tamanho Dimensão do tabuleiro.
   */
  function montarTabuleiros(tamanho) {
    celulasJogador = montarTabuleiro(el.tabuleiroJogador, tamanho, 'jogador');
    celulasInimigo = montarTabuleiro(el.tabuleiroInimigo, tamanho, 'inimigo');
    focoX = 0;
    focoY = 0;
    focoPrepX = 0;
    focoPrepY = 0;
    atualizarTabIndexInimigo();
    atualizarTabIndexJogadorPrep();
  }

  /* ---------- Estado e renderização da batalha ---------- */

  /**
   * Informa se o jogador pode disparar neste instante.
   * @returns {boolean} `true` quando é a vez do jogador e não há animação em curso.
   */
  function podeDisparar() {
    return modoAtual === MODO_BATALHA &&
      Boolean(estado) &&
      estado.fase === 'jogando' &&
      estado.vezDe === 'jogador' &&
      !ocupado;
  }

  /**
   * Constrói um mapa de células ocupadas por naves, com orientação.
   * @param {Array} naves Lista de naves de um lado.
   * @returns {Object} Mapa `chave -> { nave, orientacao }`.
   */
  function mapearNaves(naves) {
    const mapa = {};
    naves.forEach(function (nave) {
      const horizontal = nave.celulas.length > 1 && nave.celulas.every(function (celula) {
        return celula.y === nave.celulas[0].y;
      });
      const orientacao = horizontal ? 'h' : 'v';
      nave.celulas.forEach(function (celula) {
        mapa[chaveCelula(celula.x, celula.y)] = { nave: nave, orientacao: orientacao };
      });
    });
    return mapa;
  }

  /**
   * Remove atributos e dados temporários usados apenas durante a preparação.
   * @param {HTMLElement} botao Célula a limpar.
   */
  function limparDadosPreparacao(botao) {
    delete botao.dataset.previa;
    delete botao.dataset.previaValida;
    delete botao.dataset.recolher;
    delete botao.dataset.naveId;
    botao.classList.remove('celula--prep-nave', 'celula--previa', 'celula--previa-valida', 'celula--previa-invalida', 'celula--recolher');
  }

  /**
   * Atualiza as células do Meu Radar durante a batalha (somente consulta).
   * @param {Object} estadoAtual Estado retornado pelo motor.
   */
  function renderizarTabuleiroJogador(estadoAtual) {
    const mapa = mapearNaves(estadoAtual.jogador.naves);
    const tabuleiro = estadoAtual.jogador.tabuleiro;

    for (let y = 0; y < tabuleiro.length; y += 1) {
      for (let x = 0; x < tabuleiro[y].length; x += 1) {
        const botao = celulasJogador[y] && celulasJogador[y][x];
        if (!botao) {
          continue;
        }
        limparDadosPreparacao(botao);
        botao.disabled = true;
        botao.tabIndex = -1;
        botao.removeAttribute('aria-disabled');
        const valor = tabuleiro[y][x];
        const info = mapa[chaveCelula(x, y)];
        let visual = 'agua';
        let sufixo = '';
        let descricao = 'água';

        if (info) {
          sufixo = '-' + info.orientacao;
          if (info.nave.afundada) {
            visual = 'afundado';
            sufixo = '';
            descricao = info.nave.nome + ' afundado';
          } else if (valor === 'acerto') {
            visual = 'atingido';
            descricao = info.nave.nome + ' atingido';
          } else {
            visual = 'nave';
            descricao = info.nave.nome;
          }
        } else if (valor === 'erro') {
          visual = 'erro';
          descricao = 'tiro na água';
        } else if (valor === 'acerto') {
          visual = 'atingido';
          descricao = 'atingido';
        }

        let classes = 'celula celula--' + visual;
        if (sufixo) {
          classes += ' celula--' + visual + sufixo;
        }
        botao.className = classes;
        botao.setAttribute('aria-label', 'Meu Radar, ' + coordenada(x, y) + ', ' + descricao);
      }
    }
  }

  /**
   * Atualiza as células do Radar Inimigo sem revelar naves não afundadas.
   * @param {Object} estadoAtual Estado retornado pelo motor.
   */
  function renderizarTabuleiroInimigo(estadoAtual) {
    const mapa = mapearNaves(estadoAtual.cpu.naves);
    const tabuleiro = estadoAtual.cpu.tabuleiro;
    const fim = estadoAtual.fase === 'fim';

    for (let y = 0; y < tabuleiro.length; y += 1) {
      for (let x = 0; x < tabuleiro[y].length; x += 1) {
        const botao = celulasInimigo[y] && celulasInimigo[y][x];
        if (!botao) {
          continue;
        }
        botao.disabled = false;
        const valor = tabuleiro[y][x];
        const info = mapa[chaveCelula(x, y)];
        const nave = info ? info.nave : null;
        let visual = 'desconhecido';
        let sufixo = '';
        let descricao = 'não explorado';

        if (valor === 'erro') {
          visual = 'erro';
          descricao = 'tiro na água';
        } else if (nave && nave.afundada) {
          visual = 'afundado';
          descricao = nave.nome + ' afundado';
        } else if (valor === 'acerto') {
          visual = 'acerto';
          descricao = 'acerto em nave inimiga';
        } else if (fim && nave) {
          visual = 'nave-revelada';
          sufixo = '-' + info.orientacao;
          descricao = nave.nome + ' revelada';
        }

        let classes = 'celula celula--' + visual;
        if (sufixo) {
          classes += ' celula--' + visual + sufixo;
        }
        botao.className = classes;
        botao.setAttribute('aria-label', 'Radar Inimigo, ' + coordenada(x, y) + ', ' + descricao);
      }
    }
  }

  /**
   * Limpa o Radar Inimigo na preparação para não vazar posições nem mostrar grades antigas.
   */
  function renderizarTabuleiroInimigoNeutro() {
    const tamanho = celulasInimigo.length || tamanhoAtual || TAMANHO_PADRAO;
    for (let y = 0; y < tamanho; y += 1) {
      for (let x = 0; x < tamanho; x += 1) {
        const botao = celulasInimigo[y] && celulasInimigo[y][x];
        if (!botao) {
          continue;
        }
        botao.className = 'celula celula--desconhecido';
        botao.disabled = true;
        botao.tabIndex = -1;
        botao.setAttribute('aria-disabled', 'true');
        botao.setAttribute('aria-label', 'Radar Inimigo, ' + coordenada(x, y) + ', aguardando o início da batalha');
      }
    }
  }

  /**
   * Atualiza quais células inimigas estão jogáveis e seus atributos de acessibilidade.
   */
  function atualizarInteratividadeInimigo() {
    if (!celulasInimigo.length) {
      return;
    }
    if (modoAtual !== MODO_BATALHA || !estado) {
      for (let y = 0; y < celulasInimigo.length; y += 1) {
        for (let x = 0; x < celulasInimigo[y].length; x += 1) {
          const botao = celulasInimigo[y][x];
          botao.classList.remove('celula--ativa');
          botao.setAttribute('aria-disabled', 'true');
        }
      }
      return;
    }

    const jogavel = podeDisparar();
    const tabuleiro = estado.cpu.tabuleiro;
    for (let y = 0; y < celulasInimigo.length; y += 1) {
      for (let x = 0; x < celulasInimigo[y].length; x += 1) {
        const botao = celulasInimigo[y][x];
        const valor = tabuleiro[y][x];
        const explorada = valor !== 'agua' && valor !== 'nave';
        const ativa = jogavel && !explorada;
        botao.classList.toggle('celula--ativa', ativa);
        botao.setAttribute('aria-disabled', ativa ? 'false' : 'true');
      }
    }
  }

  /**
   * Atualiza o atributo `tabindex` das células inimigas (roving tabindex).
   */
  function atualizarTabIndexInimigo() {
    const ativoPrep = modoAtual === MODO_PREPARACAO;
    for (let y = 0; y < celulasInimigo.length; y += 1) {
      for (let x = 0; x < celulasInimigo[y].length; x += 1) {
        const botao = celulasInimigo[y][x];
        botao.tabIndex = (!ativoPrep && x === focoX && y === focoY) ? 0 : -1;
      }
    }
  }

  /**
   * Move o foco do teclado para uma célula do Radar Inimigo.
   * @param {number} x Coluna de destino.
   * @param {number} y Linha de destino.
   */
  function focarCelulaInimiga(x, y) {
    const botao = celulasInimigo[y] && celulasInimigo[y][x];
    if (!botao) {
      return;
    }
    focoX = x;
    focoY = y;
    atualizarTabIndexInimigo();
    botao.focus();
  }

  /**
   * Define o visual e o texto do indicador de turno.
   * @param {'jogador'|'cpu'|'fim'|'prep'} variacao Tema visual do indicador.
   * @param {string} rotulo Rótulo curto.
   * @param {string} texto Mensagem principal.
   */
  function definirStatusTurno(variacao, rotulo, texto) {
    el.indicadorTurno.classList.remove('turno--jogador', 'turno--cpu', 'turno--fim', 'turno--prep');
    el.indicadorTurno.classList.add('turno--' + variacao);
    el.rotuloTurno.textContent = rotulo;
    el.textoTurno.textContent = texto;
  }

  /**
   * Reflete o estado atual do turno no indicador principal durante a batalha.
   */
  function atualizarTurno() {
    if (modoAtual === MODO_PREPARACAO) {
      definirStatusTurno(
        'prep',
        'Preparação da frota',
        'Posicione suas naves no Meu Radar e clique em Iniciar batalha.'
      );
      return;
    }
    if (!estado) {
      return;
    }
    if (estado.fase === 'fim') {
      const venceu = estado.vencedor === 'jogador';
      definirStatusTurno(
        'fim',
        'Partida encerrada',
        venceu ? 'Vitória! Frota inimiga destruída.' : 'Derrota. Sua frota foi destruída.'
      );
      return;
    }
    if (estado.vezDe === 'cpu') {
      definirStatusTurno('cpu', 'Turno da CPU', 'Radar inimigo varrendo... aguarde o contra-ataque.');
      return;
    }
    definirStatusTurno('jogador', 'Seu turno', 'Escolha uma coordenada no Radar Inimigo');
  }

  /**
   * Cria um chip de nave para o placar lateral.
   * @param {Object} opcoes Dados visuais do chip.
   * @returns {HTMLLIElement} Item de lista pronto.
   */
  function criarChipNave(opcoes) {
    const item = criarElemento('li', 'nave-chip ' + opcoes.classe);

    const farol = criarElemento('span', 'nave-chip__farol');
    farol.setAttribute('aria-hidden', 'true');

    const nome = criarElemento('span', 'nave-chip__nome', opcoes.nome);

    const situacao = criarElemento('span', 'nave-chip__estado', opcoes.estado);
    if (opcoes.pips) {
      const pips = criarElemento('span', 'nave-chip__pips');
      pips.setAttribute('aria-hidden', 'true');
      opcoes.pips.forEach(function (classePip) {
        pips.appendChild(criarElemento('span', classePip));
      });
      situacao.appendChild(pips);
    }

    item.appendChild(farol);
    item.appendChild(nome);
    item.appendChild(situacao);
    return item;
  }

  /**
   * Renderiza os chips e contadores de naves durante a batalha.
   * @param {Object} estadoAtual Estado retornado pelo motor.
   */
  function renderizarPlacar(estadoAtual) {
    const navesJogador = estadoAtual.jogador.naves;
    const navesInimigo = estadoAtual.cpu.naves;
    const fim = estadoAtual.fase === 'fim';

    el.contadorJogador.textContent = String(estadoAtual.jogador.navesRestantes);
    el.totalJogador.textContent = '/' + navesJogador.length;
    el.contadorInimigo.textContent = String(estadoAtual.cpu.navesRestantes);
    el.totalInimigo.textContent = '/' + navesInimigo.length;

    el.navesJogador.textContent = '';
    navesJogador.forEach(function (nave) {
      let classe = 'nave-chip--intacta';
      let situacao = 'Intacta';
      if (nave.afundada) {
        classe = 'nave-chip--afundada';
        situacao = 'Afundada';
      } else if (nave.acertos > 0) {
        classe = 'nave-chip--avariada';
        situacao = 'Avariada';
      }
      const pips = [];
      for (let i = 0; i < nave.tamanho; i += 1) {
        if (nave.afundada) {
          pips.push('pip pip--perdido');
        } else if (i < nave.acertos) {
          pips.push('pip pip--avariado');
        } else {
          pips.push('pip');
        }
      }
      el.navesJogador.appendChild(criarChipNave({ classe: classe, nome: nave.nome, estado: situacao, pips: pips }));
    });

    el.navesInimigo.textContent = '';
    navesInimigo.forEach(function (nave) {
      if (nave.afundada) {
        el.navesInimigo.appendChild(criarChipNave({
          classe: 'nave-chip--afundada',
          nome: nave.nome,
          estado: 'Afundada'
        }));
      } else if (fim) {
        el.navesInimigo.appendChild(criarChipNave({
          classe: 'nave-chip--revelada',
          nome: nave.nome,
          estado: 'Não afundada'
        }));
      } else {
        el.navesInimigo.appendChild(criarChipNave({
          classe: 'nave-chip--oculta',
          nome: 'Sinal hostil',
          estado: 'Não identificada'
        }));
      }
    });
  }

  /**
   * Renderiza os chips do Meu Radar a partir do modelo de preparação (não da engine).
   * @param {Object} estadoPrep Estado devolvido por `modeloPreparacao.obterEstado()`.
   */
  function renderizarChipsJogadorPreparacao(estadoPrep) {
    el.contadorJogador.textContent = String(estadoPrep.posicionadas);
    el.totalJogador.textContent = '/' + estadoPrep.total;

    el.navesJogador.textContent = '';
    estadoPrep.naves.forEach(function (nave) {
      const pips = [];
      for (let i = 0; i < nave.tamanho; i += 1) {
        pips.push('pip');
      }
      el.navesJogador.appendChild(criarChipNave({
        classe: nave.posicionada ? 'nave-chip--intacta' : 'nave-chip--pendente-prep',
        nome: nave.nome,
        estado: nave.posicionada ? 'No radar' : 'Pendente',
        pips: pips
      }));
    });

    el.navesInimigo.textContent = '';
    for (let i = 0; i < estadoPrep.total; i += 1) {
      el.navesInimigo.appendChild(criarChipNave({
        classe: 'nave-chip--oculta',
        nome: 'Sinal hostil',
        estado: 'Não identificada'
      }));
    }
    el.contadorInimigo.textContent = String(estadoPrep.total);
    el.totalInimigo.textContent = '/' + estadoPrep.total;
  }

  /**
   * Redesenha toda a interface durante a batalha a partir do estado do motor.
   */
  function renderizar() {
    if (modoAtual !== MODO_BATALHA || !estado) {
      return;
    }
    renderizarTabuleiroJogador(estado);
    renderizarTabuleiroInimigo(estado);
    renderizarPlacar(estado);
    atualizarInteratividadeInimigo();
    atualizarTabIndexInimigo();
    atualizarTurno();
  }

  /* ---------- Log de combate ---------- */

  /**
   * Adiciona uma linha ao log de combate, mantendo apenas as mais recentes.
   * @param {string} tipo Classe semântica da linha.
   * @param {string} simbolo Símbolo visual (oculto para leitores de tela).
   * @param {string} texto Mensagem em português.
   */
  function adicionarLog(tipo, simbolo, texto) {
    const item = criarElemento('li', 'log__item log__item--' + tipo);
    const marca = criarElemento('span', 'log__simbolo', simbolo);
    marca.setAttribute('aria-hidden', 'true');
    const corpo = criarElemento('span', 'log__texto', texto);

    item.appendChild(marca);
    item.appendChild(corpo);
    el.log.appendChild(item);

    while (el.log.children.length > LIMITE_LOG) {
      el.log.removeChild(el.log.firstElementChild);
    }
    el.log.scrollTop = el.log.scrollHeight;
  }

  /* ---------- Animações ---------- */

  /**
   * Lança um traço de projétil entre o tabuleiro atacante e a célula alvo.
   * @param {'jogador'|'cpu'} lado Quem disparou.
   * @param {HTMLElement} botaoAlvo Célula atingida.
   */
  function animarProjetao(lado, botaoAlvo) {
    if (prefereMovimentoReduzido() || !botaoAlvo || modoAtual !== MODO_BATALHA) {
      return;
    }
    const origem = lado === 'jogador' ? el.tabuleiroJogador : el.tabuleiroInimigo;
    const retanguloOrigem = origem.getBoundingClientRect();
    const retanguloAlvo = botaoAlvo.getBoundingClientRect();

    const x1 = retanguloOrigem.left + (retanguloOrigem.width / 2);
    const y1 = retanguloOrigem.top + (retanguloOrigem.height / 2);
    const x2 = retanguloAlvo.left + (retanguloAlvo.width / 2);
    const y2 = retanguloAlvo.top + (retanguloAlvo.height / 2);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distancia = Math.sqrt((dx * dx) + (dy * dy));
    if (distancia <= 0) {
      return;
    }
    const angulo = Math.atan2(dy, dx) * GRAUS_POR_RADIANO;

    const projetil = criarElemento('span', 'projetao projetao--' + lado);
    projetil.setAttribute('aria-hidden', 'true');
    projetil.style.left = x1 + 'px';
    projetil.style.top = y1 + 'px';
    projetil.style.width = distancia + 'px';
    projetil.style.setProperty('--angulo', angulo + 'deg');
    documento.body.appendChild(projetil);

    const remover = function () {
      if (projetil.parentNode) {
        projetil.parentNode.removeChild(projetil);
      }
    };
    projetil.addEventListener('animationend', remover, { once: true });
    agendarLimpeza(remover, VALIDADE_PROJETIL);
  }

  /**
   * Remove projéteis que ainda estejam em voo.
   */
  function limparProjeteis() {
    const projeteis = documento.querySelectorAll('.projetao');
    for (let i = 0; i < projeteis.length; i += 1) {
      if (projeteis[i].parentNode) {
        projeteis[i].parentNode.removeChild(projeteis[i]);
      }
    }
  }

  /**
   * Aplica a classe de animação de impacto conforme o resultado do tiro.
   * @param {HTMLElement} botao Célula atingida.
   * @param {Object} resultado Resultado retornado pelo motor.
   */
  function animarImpacto(botao, resultado) {
    if (!botao) {
      return;
    }
    botao.classList.remove('celula--alvo');
    let classe = 'animar-agua';
    let duracao = DURACAO_AGUA;
    if (resultado.afundou) {
      classe = 'animar-afundar';
      duracao = DURACAO_AFUNDAR;
    } else if (resultado.acerto) {
      classe = 'animar-explosao';
      duracao = DURACAO_EXPLOSAO;
    }
    botao.classList.add(classe);
    agendarLimpeza(function () {
      botao.classList.remove(classe);
    }, duracao);
  }

  /* ---------- Preparação da frota (modelo e renderização) ---------- */

  /**
   * Obtém `window.GamePreparacao` e cria uma instância isolada do modelo quando possível.
   * @returns {Object|null} Instância do modelo de preparação, ou `null` se indisponível.
   */
  function criarModeloPreparacao() {
    const modulo = janela.GamePreparacao || null;
    if (!modulo) {
      return null;
    }
    if (typeof modulo.criar === 'function') {
      try {
        return modulo.criar();
      } catch (erro) {
        // Usa a instância padrão exportada se a fábrica falhar.
      }
    }
    return modulo;
  }

  /**
   * Atualiza o roving tabindex das células do Meu Radar durante a preparação.
   */
  function atualizarTabIndexJogadorPrep() {
    const ativoPrep = modoAtual === MODO_PREPARACAO;
    for (let y = 0; y < celulasJogador.length; y += 1) {
      for (let x = 0; x < celulasJogador[y].length; x += 1) {
        celulasJogador[y][x].tabIndex = (ativoPrep && x === focoPrepX && y === focoPrepY) ? 0 : -1;
      }
    }
  }

  /**
   * Localiza a nave (definição e estado) no retrato do modelo pelo id.
   * @param {Array} naves Lista `naves` de `obterEstado()` do modelo.
   * @param {string|null} id Id procurado.
   * @returns {Object|null} Nave encontrada ou `null`.
   */
  function buscarNavePrep(naves, id) {
    for (let i = 0; i < naves.length; i += 1) {
      if (naves[i].id === id) {
        return naves[i];
      }
    }
    return null;
  }

  /**
   * Renderiza a grade do Meu Radar durante a preparação com posições, prévia e recolher.
   */
  function renderizarTabuleiroJogadorPreparacao() {
    if (!celulasJogador.length) {
      return;
    }
    if (!modeloPreparacao || typeof modeloPreparacao.obterEstado !== 'function') {
      for (let y = 0; y < celulasJogador.length; y += 1) {
        for (let x = 0; x < celulasJogador[y].length; x += 1) {
          const celula = celulasJogador[y][x];
          celula.className = 'celula celula--agua';
          celula.disabled = true;
          celula.setAttribute('aria-label', 'Meu Radar indisponível: preparação.js não carregado');
        }
      }
      return;
    }

    const estadoPrep = modeloPreparacao.obterEstado();
    const mapa = {};
    estadoPrep.frota.forEach(function (posicao) {
      const nave = buscarNavePrep(estadoPrep.naves, posicao.id);
      if (!nave) {
        return;
      }
      for (let i = 0; i < nave.tamanho; i += 1) {
        const cx = posicao.horizontal ? posicao.x + i : posicao.x;
        const cy = posicao.horizontal ? posicao.y : posicao.y + i;
        mapa[chaveCelula(cx, cy)] = {
          id: nave.id,
          nome: nave.nome,
          orientacao: posicao.horizontal ? 'h' : 'v'
        };
      }
    });

    let previa = null;
    let ocupantePrevisto = null;
    if (previaAtiva) {
      if (typeof modeloPreparacao.obterNaveEm === 'function') {
        const idOcupante = modeloPreparacao.obterNaveEm(previaX, previaY);
        ocupantePrevisto = idOcupante ? buscarNavePrep(estadoPrep.naves, idOcupante) : null;
      }
      if (!ocupantePrevisto && typeof modeloPreparacao.preVisualizar === 'function') {
        previa = modeloPreparacao.preVisualizar(previaX, previaY);
      }
    }

    const chavesPrevia = {};
    if (previa && Array.isArray(previa.celulas)) {
      previa.celulas.forEach(function (celula) {
        if (celula && celula.dentro !== false) {
          chavesPrevia[chaveCelula(celula.x, celula.y)] = true;
        }
      });
    }

    const nomeSelecionada = (buscarNavePrep(estadoPrep.naves, estadoPrep.selecionadaId) || {}).nome || null;

    for (let y = 0; y < celulasJogador.length; y += 1) {
      for (let x = 0; x < celulasJogador[y].length; x += 1) {
        const botao = celulasJogador[y][x];
        limparDadosPreparacao(botao);
        botao.disabled = false;
        botao.setAttribute('aria-disabled', 'false');
        botao.tabIndex = (x === focoPrepX && y === focoPrepY) ? 0 : -1;

        const info = mapa[chaveCelula(x, y)];
        let classes = 'celula celula--agua';
        let rotuloBase = nomeSelecionada
          ? 'Meu Radar, ' + coordenada(x, y) + ', vazio. Clique para posicionar ' + nomeSelecionada + '.'

          : 'Meu Radar, ' + coordenada(x, y) + ', vazio.';

        if (info) {
          classes = 'celula celula--nave celula--nave-' + info.orientacao + ' celula--prep-nave';
          botao.dataset.naveId = info.id;
          rotuloBase = 'Meu Radar, ' + coordenada(x, y) + ', ' + info.nome + ' posicionada. Clique para recolher.';
        }

        let rotuloFinal = rotuloBase;
        if (previaAtiva && ocupantePrevisto && info && info.id === ocupantePrevisto.id) {
          classes += ' celula--previa celula--recolher';
          botao.dataset.recolher = 'true';
          rotuloFinal = 'Meu Radar, ' + coordenada(x, y) + ', clique para recolher ' + ocupantePrevisto.nome + '.';
        } else if (previaAtiva && previa && chavesPrevia[chaveCelula(x, y)]) {
          classes += previa.valida
            ? ' celula--previa celula--previa-valida'
            : ' celula--previa celula--previa-invalida';
          botao.dataset.previa = previa.valida ? 'valida' : 'invalida';
          botao.dataset.previaValida = previa.valida ? 'true' : 'false';
          if (x === previaX && y === previaY) {
            rotuloFinal = previa.valida
              ? 'Meu Radar, ' + coordenada(x, y) + ', posição válida para ' + previa.nome + '. Clique ou pressione Enter para posicionar.'
              : 'Meu Radar, ' + coordenada(x, y) + ', posição inválida para ' + previa.nome + ': ' + descreverMotivoInvalido(previa.motivo) + '.';
          } else {
            rotuloFinal = (previa.valida ? 'Prévia válida. ' : 'Prévia inválida. ') + rotuloBase;
          }
        }

        botao.className = classes;
        botao.setAttribute('aria-label', rotuloFinal);
      }
    }

    atualizarPreviaTexto(previa, ocupantePrevisto);
  }

  /**
   * Atualiza a linha visível de orientação/prévia abaixo do resumo da preparação.
   * @param {Object|null} previa Resultado atual de `preVisualizar`.
   * @param {Object|null} ocupantePrevisto Nave sob o cursor quando a prévia é de recolher.
   */
  function atualizarPreviaTexto(previa, ocupantePrevisto) {
    if (!el.previaTexto) {
      return;
    }
    if (!previaAtiva || (!previa && !ocupantePrevisto)) {
      el.previaTexto.textContent = '';
      el.previaTexto.dataset.tipo = 'nenhuma';
      return;
    }
    if (ocupantePrevisto) {
      el.previaTexto.textContent = 'Em ' + coordenada(previaX, previaY) + ': clique para recolher ' + ocupantePrevisto.nome + '.';
      el.previaTexto.dataset.tipo = 'recolher';
      return;
    }
    el.previaTexto.textContent = previa.valida
      ? 'Prévia em ' + coordenada(previaX, previaY) + ': posição válida (' + (previa.horizontal ? 'horizontal' : 'vertical') + ').'
      : 'Prévia em ' + coordenada(previaX, previaY) + ': posição inválida — ' + descreverMotivoInvalido(previa.motivo) + '.';
    el.previaTexto.dataset.tipo = previa.valida ? 'valida' : 'invalida';
  }

  /**
   * Constrói uma única vez os botões da lista de naves da preparação (preserva foco nas trocas).
   */
  function inicializarListaNavesPrep() {
    itensListaNaves = [];
    if (!el.listaNavesPrep) {
      return;
    }
    el.listaNavesPrep.textContent = '';
    if (!modeloPreparacao || typeof modeloPreparacao.obterDefinicoes !== 'function') {
      return;
    }

    const definicoes = modeloPreparacao.obterDefinicoes();
    definicoes.forEach(function (definicao, indice) {
      const item = criarElemento('li', 'lista-naves-prep__item');
      const botao = criarElemento('button', 'nave-prep');
      botao.type = 'button';
      botao.dataset.naveId = definicao.id;
      botao.setAttribute('aria-pressed', 'false');
      botao.setAttribute('aria-label', definicao.nome + ', ' + formatarContagem(definicao.tamanho, 'espaço', 'espaços') + '. Selecionar nave.');

      const nome = criarElemento('span', 'nave-prep__nome', definicao.nome);
      const status = criarElemento('span', 'nave-prep__status', 'Pendente');

      const info = criarElemento('span', 'nave-prep__info');
      const pips = criarElemento('span', 'nave-prep__pips');
      pips.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < definicao.tamanho; i += 1) {
        pips.appendChild(criarElemento('span', 'nave-prep__pip'));
      }
      const textoTamanho = criarElemento('span', '', formatarContagem(definicao.tamanho, 'célula', 'células'));
      info.appendChild(pips);
      info.appendChild(textoTamanho);

      botao.appendChild(nome);
      botao.appendChild(status);
      botao.appendChild(info);
      item.appendChild(botao);
      el.listaNavesPrep.appendChild(item);

      botao.addEventListener('click', function () {
        aoSelecionarNavePrep(definicao.id);
      });
      botao.addEventListener('keydown', function (evento) {
        aoTeclarNaveListaPrep(evento, indice);
      });

      itensListaNaves.push({ id: definicao.id, botao: botao, status: status });
    });
  }

  /**
   * Atualiza seleção e situação (posicionada/pendente) da lista de naves.
   * @param {Object} estadoPrep Estado atual do modelo.
   */
  function renderizarListaNavesPrep(estadoPrep) {
    itensListaNaves.forEach(function (item) {
      const nave = buscarNavePrep(estadoPrep.naves, item.id);
      if (!nave) {
        return;
      }
      const selecionada = estadoPrep.selecionadaId === item.id;
      item.botao.classList.toggle('nave-prep--pendente', !nave.posicionada);
      item.botao.setAttribute('aria-pressed', selecionada ? 'true' : 'false');
      item.botao.dataset.posicionada = nave.posicionada ? 'true' : 'false';
      item.status.textContent = selecionada ? 'Selecionada' : (nave.posicionada ? 'No radar' : 'Pendente');
      const orientacaoTexto = nave.posicionada ? (nave.horizontal ? 'horizontal' : 'vertical') : null;
      let rotuloAria = nave.nome + ', ' + formatarContagem(nave.tamanho, 'espaço', 'espaços') + '. ';
      if (nave.posicionada) {
        rotuloAria += 'No radar (' + orientacaoTexto + '), em ' + coordenada(nave.x, nave.y) + '. Selecionar para reposicionar.';
      } else {
        rotuloAria += 'Ainda fora do radar. Selecionar para posicionar.';
      }
      item.botao.setAttribute('aria-label', rotuloAria);
    });
  }

  /**
   * Atualiza contadores, orientação, botões e mensagem de status da preparação.
   */
  function renderizarMetaPreparacao() {
    if (!modeloPreparacao || typeof modeloPreparacao.obterEstado !== 'function') {
      el.contadorPreparacao.textContent = '0';
      el.prepContagemTexto.textContent = 'Preparação indisponível';
      el.botaoIniciarBatalha.disabled = true;
      el.botaoGirar.disabled = true;
      el.botaoSortearFrota.disabled = true;
      el.botaoLimparFrota.disabled = true;
      el.statusPreparacao.textContent = 'O módulo de preparação não está disponível. Verifique preparacao.js.';
      return;
    }

    const estadoPrep = modeloPreparacao.obterEstado();
    el.contadorPreparacao.textContent = String(estadoPrep.posicionadas);
    el.prepOrientacao.textContent = estadoPrep.horizontal ? 'horizontal' : 'vertical';
    el.prepContagemTexto.textContent =
      formatarContagem(estadoPrep.posicionadas, 'de ' + estadoPrep.total + ' nave posicionada', 'de ' + estadoPrep.total + ' naves posicionadas');

    el.botaoIniciarBatalha.disabled = !estadoPrep.completa;
    el.botaoGirar.disabled = false;
    el.botaoSortearFrota.disabled = false;
    el.botaoLimparFrota.disabled = false;

    if (mensagemPreparacao) {
      el.statusPreparacao.textContent = mensagemPreparacao;
    } else if (estadoPrep.completa) {
      el.statusPreparacao.textContent = 'Frota pronta! Ajuste uma nave se quiser ou clique em Iniciar batalha.';
    } else {
      const faltam = estadoPrep.total - estadoPrep.posicionadas;
      el.statusPreparacao.textContent = 'Faltam ' + formatarContagem(faltam, 'nave', 'naves') + ' para completar a frota.';
    }
  }

  /**
   * Renderiza tudo o que depende do modelo na fase de preparação.
   */
  function renderizarPreparacao() {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao || typeof modeloPreparacao.obterEstado !== 'function') {
      renderizarTabuleiroJogadorPreparacao();
      renderizarMetaPreparacao();
      return;
    }
    const estadoPrep = modeloPreparacao.obterEstado();
    renderizarTabuleiroJogadorPreparacao();
    renderizarChipsJogadorPreparacao(estadoPrep);
    renderizarListaNavesPrep(estadoPrep);
    renderizarMetaPreparacao();
  }

  /**
   * Define a posição e ativação da prévia, evitando re-renderizações redundantes.
   * @param {number} x Coluna de referência da âncora.
   * @param {number} y Linha de referência da âncora.
   * @param {boolean} ativa Se a prévia deve ficar visível.
   */
  function definirPrevia(x, y, ativa) {
    const mudou = previaX !== x || previaY !== y || previaAtiva !== ativa;
    previaX = x;
    previaY = y;
    previaAtiva = ativa;
    if (mudou) {
      renderizarTabuleiroJogadorPreparacao();
    }
    atualizarTabIndexJogadorPrep();
  }

  /* ---------- Eventos da preparação ---------- */

  /**
   * Encontra o botão de célula a partir de um alvo de evento dentro de um contêiner.
   * @param {EventTarget} alvo Alvo original do evento.
   * @param {HTMLElement} conteiner Grade que contém as células.
   * @returns {HTMLElement|null} Botão da célula encontrado ou `null`.
   */
  function encontrarBotaoCelula(alvo, conteiner) {
    let nodo = alvo;
    while (nodo && nodo !== conteiner) {
      if (nodo.tagName === 'BUTTON' && nodo.dataset && nodo.dataset.x !== undefined) {
        return nodo;
      }
      nodo = nodo.parentNode;
    }
    return null;
  }

  /**
   * Seleciona uma nave na lista da preparação.
   * @param {string} id Id da nave a selecionar.
   */
  function aoSelecionarNavePrep(id) {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao) {
      return;
    }
    if (!modeloPreparacao.selecionar(id)) {
      return;
    }
    const estadoPrep = modeloPreparacao.obterEstado();
    const nave = buscarNavePrep(estadoPrep.naves, id);
    const nome = nave ? nave.nome : 'Nave';
    mensagemPreparacao = nave && nave.posicionada
      ? nome + ' selecionada (já está no radar). Clique em uma célula vazia para movê-la ou nela para recolher.'
      : nome + ' selecionada. Clique no Meu Radar para posicionar.';
    renderizarPreparacao();
  }

  /**
   * Navega entre os botões da lista de naves com as setas do teclado.
   * @param {KeyboardEvent} evento Evento de teclado.
   * @param {number} indice Índice atual na lista.
   */
  function aoTeclarNaveListaPrep(evento, indice) {
    const total = itensListaNaves.length;
    if (!total) {
      return;
    }
    let destino = null;
    if (evento.key === 'ArrowRight') {
      destino = Math.min(indice + 1, total - 1);
    } else if (evento.key === 'ArrowLeft') {
      destino = Math.max(indice - 1, 0);
    } else if (evento.key === 'ArrowDown') {
      destino = Math.min(indice + COLUNAS_LISTA_NAVES, total - 1);
    } else if (evento.key === 'ArrowUp') {
      destino = Math.max(indice - COLUNAS_LISTA_NAVES, 0);
    } else if (evento.key === 'Home') {
      destino = 0;
    } else if (evento.key === 'End') {
      destino = total - 1;
    }

    if (destino !== null) {
      evento.preventDefault();
      itensListaNaves[destino].botao.focus();
    }
  }

  /**
   * Gira a orientação da nave selecionada (botão Girar ou tecla R).
   */
  function girarPreparacao() {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao || typeof modeloPreparacao.girar !== 'function') {
      return;
    }
    const horizontal = modeloPreparacao.girar();
    const estadoPrep = modeloPreparacao.obterEstado();
    const nave = buscarNavePrep(estadoPrep.naves, estadoPrep.selecionadaId);
    mensagemPreparacao = (nave ? nave.nome + ' girada: ' : 'Orientação: ') + (horizontal ? 'horizontal.' : 'vertical.');
    renderizarPreparacao();
  }

  /**
   * Sorteia uma frota inteira válida no modelo e atualiza a prévia.
   */
  function aoSortearPreparacao() {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao || typeof modeloPreparacao.sortear !== 'function') {
      return;
    }
    modeloPreparacao.sortear();
    previaAtiva = false;
    mensagemPreparacao = 'Frota sorteada e posicionada! Ajuste se quiser ou inicie a batalha.';
    renderizarPreparacao();
  }

  /**
   * Limpa todas as naves do Meu Radar no modelo.
   */
  function aoLimparPreparacao() {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao || typeof modeloPreparacao.limpar !== 'function') {
      return;
    }
    modeloPreparacao.limpar();
    focoPrepX = 0;
    focoPrepY = 0;
    definirPrevia(0, 0, false);
    mensagemPreparacao = 'Meu Radar limpo. Escolha uma nave e clique no tabuleiro para posicioná-la.';
    renderizarPreparacao();
  }

  /**
   * Trata o clique (mouse, toque ou Enter/Espaço) em uma célula do Meu Radar.
   * @param {MouseEvent} evento Evento de clique.
   */
  function aoClicarCelulaJogadora(evento) {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao || typeof modeloPreparacao.clicar !== 'function') {
      return;
    }
    const botao = evento.currentTarget;
    const x = Number(botao.dataset.x);
    const y = Number(botao.dataset.y);
    focoPrepX = x;
    focoPrepY = y;
    previaX = x;
    previaY = y;

    const resultado = modeloPreparacao.clicar(x, y);
    const estadoPrep = modeloPreparacao.obterEstado();
    const nave = buscarNavePrep(estadoPrep.naves, resultado && resultado.id);

    if (resultado && resultado.ok && resultado.acao === 'posicionou') {
      previaAtiva = false;
      if (estadoPrep.completa) {
        mensagemPreparacao = (nave ? nave.nome : 'Nave') + ' posicionada. Frota completa! Clique em Iniciar batalha.';
      } else {
        const proxima = buscarNavePrep(estadoPrep.naves, estadoPrep.selecionadaId);
        mensagemPreparacao = (nave ? nave.nome : 'Nave') + ' posicionada.' +
          (proxima ? ' Próxima sugerida: ' + proxima.nome + '.' : '');
      }
    } else if (resultado && resultado.ok && resultado.acao === 'recolheu') {
      previaAtiva = true;
      mensagemPreparacao = (nave ? nave.nome : 'Nave') + ' recolhida. Clique em outra célula para reposicioná-la.';
    } else {
      previaAtiva = true;
      const motivo = resultado && resultado.motivo ? resultado.motivo : 'fora_do_tabuleiro';
      mensagemPreparacao = 'Não foi possível posicionar em ' + coordenada(x, y) + ': ' + descreverMotivoInvalido(motivo) + '.';
    }

    renderizarPreparacao();
  }

  /**
   * Atualiza o foco e a prévia quando uma célula do Meu Radar recebe foco.
   * @param {FocusEvent} evento Evento de foco.
   */
  function aoFocarCelulaJogadora(evento) {
    if (modoAtual !== MODO_PREPARACAO) {
      return;
    }
    const botao = evento.currentTarget;
    const x = Number(botao.dataset.x);
    const y = Number(botao.dataset.y);
    focoPrepX = x;
    focoPrepY = y;
    definirPrevia(x, y, true);
  }

  /**
   * Move o foco do Meu Radar com as setas durante a preparação (Enter dispara o clique nativo).
   * @param {KeyboardEvent} evento Evento de teclado.
   */
  function aoTeclarCelulaJogadora(evento) {
    if (modoAtual !== MODO_PREPARACAO) {
      return;
    }
    const deslocamento = DESLOCAMENTO_TECLAS[evento.key];
    if (!deslocamento) {
      return;
    }
    evento.preventDefault();
    const botao = evento.currentTarget;
    const x = Number(botao.dataset.x);
    const y = Number(botao.dataset.y);
    const limite = celulasJogador.length - 1;
    const nx = Math.min(Math.max(x + deslocamento.dx, 0), limite);
    const ny = Math.min(Math.max(y + deslocamento.dy, 0), limite);
    focoPrepX = nx;
    focoPrepY = ny;
    definirPrevia(nx, ny, true);
    const destino = celulasJogador[ny] && celulasJogador[ny][nx];
    if (destino) {
      destino.focus();
    }
  }

  /**
   * Trata `pointerover` delegado na grade do Meu Radar para prévia por mouse/toque.
   * @param {PointerEvent} evento Evento de ponteiro.
   */
  function aoPassarPonteiroMeuRadar(evento) {
    if (modoAtual !== MODO_PREPARACAO) {
      return;
    }
    // Ignora eventos sintéticos de hover disparados por mudança de classe sob o mouse parado
    // (preserva a prévia comandada pelas setas do teclado).
    if (evento.clientX === ultimoPonteiroClientX && evento.clientY === ultimoPonteiroClientY) {
      return;
    }
    ultimoPonteiroClientX = evento.clientX;
    ultimoPonteiroClientY = evento.clientY;
    const botao = encontrarBotaoCelula(evento.target, el.tabuleiroJogador);
    if (!botao) {
      return;
    }
    ponteiroNoMeuRadar = true;
    definirPrevia(Number(botao.dataset.x), Number(botao.dataset.y), true);
  }

  /**
   * Limpa a prévia quando o ponteiro sai do Meu Radar e ele não tem foco.
   */
  function aoSairPonteiroMeuRadar() {
    ponteiroNoMeuRadar = false;
    ultimoPonteiroClientX = -1;
    ultimoPonteiroClientY = -1;
    if (modoAtual !== MODO_PREPARACAO) {
      return;
    }
    const ativo = documento.activeElement;
    if (!ativo || !el.tabuleiroJogador.contains(ativo)) {
      definirPrevia(previaX, previaY, false);
    }
  }

  /**
   * Limpa a prévia quando o foco sai da grade do Meu Radar sem ponteiro sobre ela.
   * @param {FocusEvent} evento Evento `focusout`.
   */
  function aoPerderFocoMeuRadar(evento) {
    if (modoAtual !== MODO_PREPARACAO) {
      return;
    }
    const destino = evento.relatedTarget;
    if (destino && el.tabuleiroJogador.contains(destino)) {
      return;
    }
    if (!ponteiroNoMeuRadar) {
      definirPrevia(previaX, previaY, false);
    }
  }

  /**
   * Cancela a confirmação de zerar placar quando o usuário aponta/clica fora do botão.
   * @param {PointerEvent} evento Evento `pointerdown` no documento.
   */
  function aoApontarForaDoZerar(evento) {
    blocosPlacar.forEach(function (bloco) {
      if (bloco.confirmando && evento.target !== bloco.botaoZerar && !bloco.botaoZerar.contains(evento.target)) {
        bloco.confirmando = false;
        atualizarBlocoPlacar(bloco);
      }
    });
  }

  /**
   * Atalho global da letra R para girar e Escape para cancelar confirmação de zerar placar.
   * @param {KeyboardEvent} evento Evento de teclado no documento.
   */
  function aoTeclarGlobal(evento) {
    if (evento.key === 'Escape' && !modalAberto) {
      cancelarConfirmacoesZerar();
      return;
    }
    if (modoAtual !== MODO_PREPARACAO || modalAberto) {
      return;
    }
    if (evento.defaultPrevented || evento.ctrlKey || evento.metaKey || evento.altKey) {
      return;
    }
    if (evento.key === 'r' || evento.key === 'R') {
      evento.preventDefault();
      girarPreparacao();
    }
  }

  /* ---------- Dificuldade ---------- */

  /**
   * Marca o radio correspondente a `dificuldadeAtual` como selecionado.
   */
  function sincronizarRadiosDificuldade() {
    const radios = documento.querySelectorAll('input[name="dificuldade"]');
    for (let i = 0; i < radios.length; i += 1) {
      radios[i].checked = radios[i].value === dificuldadeAtual;
    }
  }

  /**
   * Reage à troca da dificuldade, persistindo a escolha e atualizando o destaque do placar.
   * @param {Event} evento Evento `change` do radio.
   */
  function aoMudarDificuldade(evento) {
    const valor = evento.target && evento.target.value;
    if (!ehDificuldadeValida(valor)) {
      return;
    }
    dificuldadeAtual = valor;
    salvarDificuldade(dificuldadeAtual);
    sincronizarRadiosDificuldade();
    mensagemPreparacao = 'Dificuldade ajustada para ' + rotuloDificuldade(dificuldadeAtual) + '. Vale na próxima batalha.';
    if (modoAtual === MODO_PREPARACAO) {
      renderizarMetaPreparacao();
    }
    renderizarPlacares();
  }

  /* ---------- Transição entre preparação e batalha ---------- */

  /**
   * Reset comum de temporizadores, animações, modal e foco de overlay antes de mudar de fase.
   */
  function limparEstadoVisualDaPartida() {
    cancelarFluxo();
    cancelarLimpezas();
    limparProjeteis();
    geracao += 1;
    ocupado = false;
    modalAberto = false;
    el.sobreposicao.hidden = true;
    el.pagina.inert = false;
    cancelarConfirmacoesZerar();
  }

  /**
   * Aplica visibilidade de painéis, legendas e textos de moldura para um modo.
   * @param {'preparacao'|'batalha'} modo Modo visual desejado.
   */
  function aplicarModoNaMoldura(modo) {
    const ehPrep = modo === MODO_PREPARACAO;
    documento.body.dataset.modo = modo;
    el.tabuleiros.dataset.modo = modo;
    el.painelInimigo.hidden = ehPrep;
    el.painelPreparacao.hidden = !ehPrep;
    el.legendaJogador.hidden = ehPrep;
    el.legendaPreparacao.hidden = !ehPrep;
    el.dicaStatusPreparacao.hidden = !ehPrep;
    el.dicaStatusBatalha.hidden = ehPrep;

    if (ehPrep) {
      el.rotuloContadorJogador.textContent = 'no radar';
      el.contadorJogadorCaixa.setAttribute('aria-label', 'Naves da sua frota posicionadas no radar');
      el.tabuleiroJogador.setAttribute(
        'aria-label',
        'Meu Radar: preparação da sua frota. Use as setas e Enter ou clique para posicionar ou recolher naves.'
      );
    } else {
      el.rotuloContadorJogador.textContent = 'naves restantes';
      el.contadorJogadorCaixa.setAttribute('aria-label', 'Naves restantes da sua frota');
      el.tabuleiroJogador.setAttribute('aria-label', 'Meu Radar: sua frota, apenas para consulta');
    }
  }

  /**
   * Entra na fase de preparação da frota (carga inicial, Nova Partida e Jogar novamente).
   * @param {Object} [opcoes] Opções de transição.
   * @param {boolean} [opcoes.focar] `true` para focar o título da preparação.
   * @param {boolean} [opcoes.inicial] `true` apenas na carga inicial da página.
   */
  function entrarEmPreparacao(opcoes) {
    const config = opcoes || {};
    registrarResultadoSeNecessario();
    limparEstadoVisualDaPartida();

    modoAtual = MODO_PREPARACAO;
    partidaEmBatalha = false;
    previaAtiva = false;
    ponteiroNoMeuRadar = false;
    focoPrepX = 0;
    focoPrepY = 0;
    focoX = 0;
    focoY = 0;
    mensagemPreparacao = '';

    if (modeloPreparacao && typeof modeloPreparacao.estaCompleta === 'function') {
      if (!modeloPreparacao.estaCompleta() && !carregarFrotaSalvaNoModelo()) {
        if (typeof modeloPreparacao.sortear === 'function') {
          modeloPreparacao.sortear();
        }
      }
    }

    let estadoMotor = null;
    if (MOTOR && typeof MOTOR.obterEstado === 'function') {
      try {
        estadoMotor = MOTOR.obterEstado();
      } catch (erro) {
        estadoMotor = null;
      }
    }
    estado = estadoMotor;

    const tamanhoModelo = modeloPreparacao && typeof modeloPreparacao.obterEstado === 'function'
      ? modeloPreparacao.obterEstado().tamanho
      : null;
    const tamanho = tamanhoModelo || (estado && estado.tamanho) || TAMANHO_PADRAO;
    if (tamanho !== tamanhoAtual || !celulasJogador.length || !celulasInimigo.length) {
      tamanhoAtual = tamanho;
      montarTabuleiros(tamanho);
    }

    sincronizarRadiosDificuldade();
    aplicarModoNaMoldura(MODO_PREPARACAO);
    renderizarTabuleiroInimigoNeutro();
    atualizarInteratividadeInimigo();
    atualizarTabIndexInimigo();
    renderizarPreparacao();
    atualizarTurno();
    renderizarPlacares();

    adicionarLog(
      'sistema',
      SIMBOLOS_LOG.sistema,
      config.inicial
        ? 'Base naval pronta. Revise sua frota (já posicionada), escolha a dificuldade e inicie a batalha.'
        : 'Retorno à base: ajuste sua frota e a dificuldade, depois clique em Iniciar batalha.'
    );

    if (config.focar && el.tituloPreparacao) {
      el.tituloPreparacao.focus();
    }
  }

  /**
   * Valida a frota no modelo e inicia a batalha na engine com a dificuldade escolhida.
   * @returns {boolean} `true` quando a batalha foi iniciada com sucesso.
   */
  function iniciarBatalha() {
    if (modoAtual !== MODO_PREPARACAO || !modeloPreparacao || typeof modeloPreparacao.iniciar !== 'function') {
      return false;
    }
    const frota = modeloPreparacao.iniciar();
    if (!Array.isArray(frota) || !frota.length) {
      mensagemPreparacao = 'Posicione todas as naves antes de iniciar a batalha.';
      renderizarMetaPreparacao();
      return false;
    }

    registrarResultadoSeNecessario();

    const dificuldade = normalizarDificuldade(dificuldadeAtual);
    let novoEstado = null;
    try {
      novoEstado = MOTOR.novoJogo({ dificuldade: dificuldade, frota: frota });
    } catch (erro) {
      mensagemPreparacao = 'A engine recusou essa formação. Clique em Sortear frota e tente novamente.';
      renderizarMetaPreparacao();
      return false;
    }

    limparEstadoVisualDaPartida();
    partidaRegistrada = false;
    partidaEmBatalha = true;
    salvarFrotaUsada(frota);
    salvarDificuldade(dificuldade);

    estado = novoEstado || MOTOR.obterEstado();
    modoAtual = MODO_BATALHA;
    previaAtiva = false;
    focoX = 0;
    focoY = 0;

    const tamanho = estado.tamanho || TAMANHO_PADRAO;
    if (tamanho !== tamanhoAtual || !celulasJogador.length || !celulasInimigo.length) {
      tamanhoAtual = tamanho;
      montarTabuleiros(tamanho);
    }
    focoX = 0;
    focoY = 0;

    aplicarModoNaMoldura(MODO_BATALHA);
    el.log.textContent = '';
    renderizar();
    renderizarPlacares();
    adicionarLog(
      'sistema',
      SIMBOLOS_LOG.sistema,
      'Batalha iniciada (' + rotuloDificuldade(dificuldade) + '): frota posicionada por você. Sua vez de disparar!'
    );
    focarCelulaInimiga(0, 0);
    return true;
  }

  /* ---------- Estatísticas e modal de fim ---------- */

  /**
   * Calcula turnos, tiros e precisão do jogador a partir do estado final.
   * @returns {{turnos: number, tiros: number, precisao: number}} Estatísticas da partida.
   */
  function calcularEstatisticas() {
    const tiros = contarTirosJogador(estado.cpu.tabuleiro);
    let acertos = 0;
    const tabuleiro = estado.cpu.tabuleiro;
    for (let y = 0; y < tabuleiro.length; y += 1) {
      for (let x = 0; x < tabuleiro[y].length; x += 1) {
        if (tabuleiro[y][x] === 'acerto') {
          acertos += 1;
        }
      }
    }
    const precisao = tiros > 0 ? Math.round((acertos / tiros) * PORCENTAGEM) : 0;
    // Quando a CPU vence, o motor já contou o turno seguinte, que não chegou a ser jogado.
    const turnos = estado.vencedor === 'cpu' ? estado.turno - 1 : estado.turno;
    return { turnos: turnos, tiros: tiros, precisao: precisao };
  }

  /**
   * Lista os botões habilitados e visíveis dentro do modal para a armadilha de foco.
   * @returns {HTMLElement[]} Botões focáveis na ordem do DOM.
   */
  function obterBotoesFocaveisModal() {
    const encontrados = el.modal.querySelectorAll('button:not([disabled])');
    const focaveis = [];
    for (let i = 0; i < encontrados.length; i += 1) {
      const botao = encontrados[i];
      if (!botao.hidden && botao.getClientRects().length > 0) {
        focaveis.push(botao);
      }
    }
    return focaveis;
  }

  /**
   * Exibe o modal de fim de partida com estatísticas, placar atualizado e foco gerenciado.
   */
  function abrirModalFim() {
    if (!estado || estado.fase !== 'fim') {
      return;
    }
    registrarResultadoSeNecessario();
    cancelarConfirmacoesZerar();

    const venceu = estado.vencedor === 'jogador';
    const estatisticas = calcularEstatisticas();
    const nivelTexto = rotuloDificuldade(estado.dificuldade || dificuldadeAtual);

    modalAberto = true;
    el.modal.classList.toggle('modal--derrota', !venceu);
    el.modalSelo.textContent = (venceu ? 'Missão cumprida' : 'Sinal perdido') + ' · ' + nivelTexto;
    el.modalTitulo.textContent = venceu ? 'Vitória!' : 'Derrota';
    el.modalResumo.textContent = venceu
      ? 'Você localizou e destruiu toda a frota inimiga no nível ' + nivelTexto + '. O setor está seguro.'
      : 'A frota inimiga encontrou todas as suas naves no nível ' + nivelTexto + '. Reagrupe e tente outra vez.';
    el.statTurnos.textContent = String(estatisticas.turnos);
    el.statTiros.textContent = String(estatisticas.tiros);
    el.statPrecisao.textContent = estatisticas.precisao + '%';
    renderizarPlacares();
    el.pagina.inert = true;
    el.sobreposicao.hidden = false;
    el.modal.focus();
  }

  /**
   * Fecha o modal de fim de partida e devolve o foco ao tabuleiro.
   */
  function fecharModalFim() {
    if (!modalAberto) {
      return;
    }
    modalAberto = false;
    cancelarConfirmacoesZerar();
    el.sobreposicao.hidden = true;
    el.pagina.inert = false;
    if (modoAtual === MODO_BATALHA && estado && estado.fase === 'fim') {
      focarCelulaInimiga(focoX, focoY);
    }
  }

  /**
   * Mantém o foco preso ao modal (incluindo o botão de zerar placar) e trata Escape.
   * @param {KeyboardEvent} evento Evento de teclado.
   */
  function aoTeclarNoModal(evento) {
    if (!modalAberto) {
      return;
    }
    if (evento.key === 'Escape') {
      evento.preventDefault();
      fecharModalFim();
      return;
    }
    if (evento.key !== 'Tab') {
      return;
    }
    const focaveis = obterBotoesFocaveisModal();
    if (!focaveis.length) {
      evento.preventDefault();
      el.modal.focus();
      return;
    }
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = documento.activeElement;
    if (evento.shiftKey) {
      if (ativo === primeiro || ativo === el.modal || !el.modal.contains(ativo)) {
        evento.preventDefault();
        ultimo.focus();
      }
    } else if (ativo === ultimo || ativo === el.modal || !el.modal.contains(ativo)) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  /**
   * Encerra a partida: grava o placar uma vez, atualiza a tela e agenda o modal.
   * @param {number} geracaoAtual Geração da partida encerrada.
   */
  function finalizarPartida(geracaoAtual) {
    if (geracaoAtual !== geracao || modoAtual !== MODO_BATALHA) {
      return;
    }
    ocupado = true;
    estado = MOTOR.obterEstado();
    registrarResultadoSeNecessario();
    renderizar();
    renderizarPlacares();
    const venceu = estado.vencedor === 'jogador';
    adicionarLog(
      venceu ? 'vitoria' : 'derrota',
      venceu ? SIMBOLOS_LOG.vitoria : SIMBOLOS_LOG.derrota,
      venceu ? 'Vitória! Você destruiu toda a frota inimiga.' : 'Derrota. A CPU destruiu toda a sua frota.'
    );
    agendarFluxo(function () {
      tocarSom(venceu ? 'vitoria' : 'derrota');
      abrirModalFim();
    }, atraso(ATRASO_FIM), geracaoAtual);
  }

  /* ---------- Fluxo do turno ---------- */

  /**
   * Conclui o disparo do jogador após o tempo de voo do projétil.
   * @param {Object} resultado Resultado de `atirarJogador`.
   * @param {number} geracaoAtual Geração da partida.
   */
  function concluirTiroJogador(resultado, geracaoAtual) {
    if (geracaoAtual !== geracao || modoAtual !== MODO_BATALHA) {
      return;
    }
    estado = MOTOR.obterEstado();
    renderizar();
    const botao = celulasInimigo[resultado.y] && celulasInimigo[resultado.y][resultado.x];
    animarImpacto(botao, resultado);
    registrarTiroJogador(resultado);

    if (resultado.fim || estado.fase === 'fim') {
      finalizarPartida(geracaoAtual);
      return;
    }
    atualizarTurno();
    agendarFluxo(function () {
      iniciarTurnoCpu(geracaoAtual);
    }, atraso(ATRASO_CPU), geracaoAtual);
  }

  /**
   * Dispara o tiro do jogador em uma célula do Radar Inimigo.
   * @param {number} x Coluna escolhida.
   * @param {number} y Linha escolhida.
   */
  function tentarDisparo(x, y) {
    if (!podeDisparar()) {
      return;
    }
    const resultado = MOTOR.atirarJogador(x, y);
    if (!resultado || !resultado.ok) {
      estado = MOTOR.obterEstado();
      renderizar();
      return;
    }
    const geracaoAtual = geracao;
    ocupado = true;
    focoX = resultado.x;
    focoY = resultado.y;
    atualizarTabIndexInimigo();
    atualizarInteratividadeInimigo();
    definirStatusTurno('jogador', 'Disparo em curso', 'Projétil a caminho de ' + coordenada(resultado.x, resultado.y) + '...');

    tocarSom('disparo');
    const botaoAlvo = celulasInimigo[resultado.y] && celulasInimigo[resultado.y][resultado.x];
    if (botaoAlvo) {
      botaoAlvo.classList.add('celula--alvo');
    }
    animarProjetao('jogador', botaoAlvo);
    agendarFluxo(function () {
      concluirTiroJogador(resultado, geracaoAtual);
    }, atraso(ATRASO_TIRO), geracaoAtual);
  }

  /**
   * Conclui o disparo da CPU após o tempo de voo do projétil.
   * @param {Object} resultado Resultado de `turnoIA`.
   * @param {number} geracaoAtual Geração da partida.
   */
  function concluirTiroCpu(resultado, geracaoAtual) {
    if (geracaoAtual !== geracao || modoAtual !== MODO_BATALHA) {
      return;
    }
    estado = MOTOR.obterEstado();
    renderizar();
    const botao = celulasJogador[resultado.y] && celulasJogador[resultado.y][resultado.x];
    animarImpacto(botao, resultado);
    registrarTiroCpu(resultado);

    if (resultado.fim || estado.fase === 'fim') {
      finalizarPartida(geracaoAtual);
      return;
    }
    definirStatusTurno('cpu', 'Radar recarregando', 'Aguarde um instante para o próximo disparo.');
    agendarFluxo(function () {
      if (geracaoAtual !== geracao || modoAtual !== MODO_BATALHA) {
        return;
      }
      ocupado = false;
      renderizar();
      const ativo = documento.activeElement;
      if (!ativo || ativo === documento.body) {
        focarCelulaInimiga(focoX, focoY);
      }
    }, atraso(ATRASO_ENTRE_TURNOS), geracaoAtual);
  }

  /**
   * Executa o turno da CPU e agenda o impacto do disparo.
   * @param {number} geracaoAtual Geração da partida.
   */
  function iniciarTurnoCpu(geracaoAtual) {
    if (geracaoAtual !== geracao || modoAtual !== MODO_BATALHA) {
      return;
    }
    ocupado = true;
    atualizarInteratividadeInimigo();
    atualizarTurno();

    const resultado = MOTOR.turnoIA();
    if (!resultado || !resultado.ok) {
      ocupado = false;
      estado = MOTOR.obterEstado();
      renderizar();
      return;
    }

    tocarSom('disparo');
    const botaoAlvo = celulasJogador[resultado.y] && celulasJogador[resultado.y][resultado.x];
    if (botaoAlvo) {
      botaoAlvo.classList.add('celula--alvo');
    }
    definirStatusTurno('cpu', 'Ataque inimigo', 'Projétil hostil a caminho de ' + coordenada(resultado.x, resultado.y) + '...');
    animarProjetao('cpu', botaoAlvo);
    agendarFluxo(function () {
      concluirTiroCpu(resultado, geracaoAtual);
    }, atraso(ATRASO_TIRO), geracaoAtual);
  }

  /**
   * Registra o resultado do tiro do jogador no log e no áudio.
   * @param {Object} resultado Resultado de `atirarJogador`.
   */
  function registrarTiroJogador(resultado) {
    const alvo = coordenada(resultado.x, resultado.y);
    if (resultado.afundou) {
      adicionarLog('afundou', SIMBOLOS_LOG.afundou, 'Você disparou em ' + alvo + ' e afundou o ' + resultado.afundou.nome + '!');
      tocarSom('afundou');
    } else if (resultado.acerto) {
      adicionarLog('acerto', SIMBOLOS_LOG.acerto, 'Você disparou em ' + alvo + ': acerto em nave inimiga!');
      tocarSom('acerto');
    } else {
      adicionarLog('agua', SIMBOLOS_LOG.agua, 'Você disparou em ' + alvo + ': água.');
      tocarSom('agua');
    }
  }

  /**
   * Registra o resultado do tiro da CPU no log e no áudio.
   * @param {Object} resultado Resultado de `turnoIA`.
   */
  function registrarTiroCpu(resultado) {
    const alvo = coordenada(resultado.x, resultado.y);
    if (resultado.afundou) {
      adicionarLog('afundou', SIMBOLOS_LOG.afundou, 'CPU disparou em ' + alvo + ' e afundou o seu ' + resultado.afundou.nome + '!');
      tocarSom('afundou');
    } else if (resultado.acerto) {
      adicionarLog('acerto', SIMBOLOS_LOG.acerto, 'CPU disparou em ' + alvo + ': uma de suas naves foi atingida!');
      tocarSom('acerto');
    } else {
      adicionarLog('cpu', SIMBOLOS_LOG.agua, 'CPU disparou em ' + alvo + ': água.');
      tocarSom('agua');
    }
  }

  /* ---------- Eventos da batalha ---------- */

  /**
   * Trata o clique em uma célula do Radar Inimigo.
   * @param {MouseEvent} evento Evento de clique.
   */
  function aoClicarCelulaInimiga(evento) {
    if (modoAtual !== MODO_BATALHA) {
      return;
    }
    const botao = evento.currentTarget;
    const x = Number(botao.dataset.x);
    const y = Number(botao.dataset.y);
    focoX = x;
    focoY = y;
    atualizarTabIndexInimigo();
    tentarDisparo(x, y);
  }

  /**
   * Atualiza a posição do foco quando uma célula inimiga recebe foco.
   * @param {FocusEvent} evento Evento de foco.
   */
  function aoFocarCelulaInimiga(evento) {
    if (modoAtual !== MODO_BATALHA) {
      return;
    }
    const botao = evento.currentTarget;
    focoX = Number(botao.dataset.x);
    focoY = Number(botao.dataset.y);
    atualizarTabIndexInimigo();
  }

  /**
   * Navega entre células do Radar Inimigo com as setas do teclado.
   * @param {KeyboardEvent} evento Evento de teclado.
   */
  function aoTeclarCelulaInimiga(evento) {
    if (modoAtual !== MODO_BATALHA) {
      return;
    }
    const deslocamento = DESLOCAMENTO_TECLAS[evento.key];
    if (!deslocamento) {
      return;
    }
    evento.preventDefault();
    const botao = evento.currentTarget;
    const x = Number(botao.dataset.x);
    const y = Number(botao.dataset.y);
    const limite = (estado && estado.tamanho ? estado.tamanho : TAMANHO_PADRAO) - 1;
    const nx = Math.min(Math.max(x + deslocamento.dx, 0), limite);
    const ny = Math.min(Math.max(y + deslocamento.dy, 0), limite);
    focarCelulaInimiga(nx, ny);
  }

  /* ---------- Inicialização ---------- */

  /**
   * Verifica se o motor expõe os quatro métodos do contrato.
   * @returns {boolean} `true` quando a interface pode operar.
   */
  function motorValido() {
    if (!MOTOR) {
      return false;
    }
    return METODOS_MOTOR.every(function (nome) {
      return typeof MOTOR[nome] === 'function';
    });
  }

  /**
   * Coleta as referências de DOM usadas pela interface.
   */
  function coletarElementos() {
    el.pagina = documento.querySelector('.pagina');
    el.indicadorTurno = documento.getElementById('indicador-turno');
    el.rotuloTurno = documento.getElementById('rotulo-turno');
    el.textoTurno = documento.getElementById('texto-turno');
    el.botaoSom = documento.getElementById('botao-som');
    el.rotuloSom = documento.getElementById('rotulo-som');
    el.botaoMusica = documento.getElementById('botao-musica');
    el.estadoMusica = documento.getElementById('estado-musica');
    el.botaoNovaPartida = documento.getElementById('botao-nova-partida');

    el.tabuleiros = documento.getElementById('tabuleiros');
    el.painelJogador = documento.getElementById('painel-jogador');
    el.painelInimigo = documento.getElementById('painel-inimigo');
    el.painelPreparacao = documento.getElementById('painel-preparacao');
    el.tituloPreparacao = documento.getElementById('titulo-preparacao');

    el.tabuleiroJogador = documento.getElementById('tabuleiro-jogador');
    el.tabuleiroInimigo = documento.getElementById('tabuleiro-inimigo');
    el.legendaJogador = documento.getElementById('legenda-jogador');
    el.legendaPreparacao = documento.getElementById('legenda-preparacao');
    el.dicaStatusPreparacao = documento.getElementById('dica-status-preparacao');
    el.dicaStatusBatalha = documento.getElementById('dica-status-batalha');

    el.contadorJogador = documento.getElementById('contador-jogador');
    el.totalJogador = documento.getElementById('total-jogador');
    el.contadorJogadorCaixa = documento.getElementById('contador-jogador-caixa');
    el.rotuloContadorJogador = documento.getElementById('rotulo-contador-jogador');
    el.contadorInimigo = documento.getElementById('contador-inimigo');
    el.totalInimigo = documento.getElementById('total-inimigo');
    el.navesJogador = documento.getElementById('naves-jogador');
    el.navesInimigo = documento.getElementById('naves-inimigo');

    el.contadorPreparacao = documento.getElementById('contador-preparacao');
    el.prepOrientacao = documento.getElementById('prep-orientacao');
    el.prepContagemTexto = documento.getElementById('prep-contagem-texto');
    el.previaTexto = documento.getElementById('previa-texto');
    el.listaNavesPrep = documento.getElementById('lista-naves-prep');
    el.botaoGirar = documento.getElementById('botao-girar');
    el.botaoSortearFrota = documento.getElementById('botao-sortear-frota');
    el.botaoLimparFrota = documento.getElementById('botao-limpar-frota');
    el.botaoIniciarBatalha = documento.getElementById('botao-iniciar-batalha');
    el.statusPreparacao = documento.getElementById('status-preparacao');

    el.placarPreparacao = documento.getElementById('placar-preparacao');
    el.placarModal = documento.getElementById('placar-modal');

    el.log = documento.getElementById('log-combate');
    el.sobreposicao = documento.getElementById('sobreposicao-fim');
    el.modal = documento.getElementById('modal-fim');
    el.modalSelo = documento.getElementById('modal-selo');
    el.modalTitulo = documento.getElementById('modal-titulo');
    el.modalResumo = documento.getElementById('modal-resumo');
    el.statTurnos = documento.getElementById('stat-turnos');
    el.statTiros = documento.getElementById('stat-tiros');
    el.statPrecisao = documento.getElementById('stat-precisao');
    el.botaoReiniciar = documento.getElementById('botao-reiniciar');
    el.botaoFechar = documento.getElementById('botao-fechar');
  }

  /**
   * Associa os ouvintes de eventos aos controles da interface.
   */
  function ligarEventos() {
    el.botaoNovaPartida.addEventListener('click', function () {
      entrarEmPreparacao({ focar: true });
    });
    el.botaoReiniciar.addEventListener('click', function () {
      entrarEmPreparacao({ focar: true });
    });
    el.botaoFechar.addEventListener('click', fecharModalFim);
    el.botaoSom.addEventListener('click', aoClicarBotaoSom);
    el.botaoMusica.addEventListener('click', aoClicarBotaoMusica);

    el.botaoGirar.addEventListener('click', girarPreparacao);
    el.botaoSortearFrota.addEventListener('click', aoSortearPreparacao);
    el.botaoLimparFrota.addEventListener('click', aoLimparPreparacao);
    el.botaoIniciarBatalha.addEventListener('click', function () {
      iniciarBatalha();
    });

    const radios = documento.querySelectorAll('input[name="dificuldade"]');
    for (let i = 0; i < radios.length; i += 1) {
      radios[i].addEventListener('change', aoMudarDificuldade);
    }

    el.tabuleiroJogador.addEventListener('pointerover', aoPassarPonteiroMeuRadar);
    el.tabuleiroJogador.addEventListener('pointermove', aoPassarPonteiroMeuRadar);
    el.tabuleiroJogador.addEventListener('pointerleave', aoSairPonteiroMeuRadar);
    el.tabuleiroJogador.addEventListener('focusout', aoPerderFocoMeuRadar);

    el.sobreposicao.addEventListener('click', function (evento) {
      if (evento.target === el.sobreposicao) {
        fecharModalFim();
      }
    });
    el.sobreposicao.addEventListener('keydown', aoTeclarNoModal);

    documento.addEventListener('keydown', aoTeclarGlobal);
    documento.addEventListener('pointerdown', aoApontarForaDoZerar);
    documento.addEventListener('pointerdown', desbloquearAudio, { capture: true, passive: true });
    documento.addEventListener('touchstart', desbloquearAudio, { capture: true, passive: true });
    documento.addEventListener('keydown', desbloquearAudio, { capture: true });
  }

  /**
   * Exibe uma mensagem amigável quando o motor não pôde ser carregado.
   */
  function mostrarFalhaMotor() {
    const rotulo = documento.getElementById('rotulo-turno');
    const texto = documento.getElementById('texto-turno');
    if (rotulo) {
      rotulo.textContent = 'Falha na inicialização';
    }
    if (texto) {
      texto.textContent = 'Não foi possível carregar o motor do jogo (engine.js).';
    }
  }

  /**
   * Ponto de entrada da interface.
   */
  function iniciar() {
    if (!motorValido()) {
      mostrarFalhaMotor();
      return;
    }
    coletarElementos();
    dificuldadeAtual = lerDificuldadeInicial();
    modeloPreparacao = criarModeloPreparacao();

    construirBlocoPlacar(el.placarPreparacao, false);
    construirBlocoPlacar(el.placarModal, true);
    inicializarListaNavesPrep();
    ligarEventos();
    sincronizarRadiosDificuldade();
    atualizarBotaoSom();

    estado = MOTOR.obterEstado();
    if (!estado) {
      mostrarFalhaMotor();
      return;
    }
    tamanhoAtual = estado.tamanho || TAMANHO_PADRAO;
    montarTabuleiros(tamanhoAtual);
    entrarEmPreparacao({ focar: false, inicial: true });
  }

  if (documento.readyState === 'loading') {
    documento.addEventListener('DOMContentLoaded', iniciar, { once: true });
  } else {
    iniciar();
  }
}(window, document));
