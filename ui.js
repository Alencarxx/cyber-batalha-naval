(function (janela, documento) {
  'use strict';

  const MOTOR = janela.GameEngine;
  const SOM = janela.GameSound || null;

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

  const SIMBOLOS_LOG = Object.freeze({
    sistema: '\u00bb',
    agua: '\u25cb',
    acerto: '\u00d7',
    afundou: '\u25c6',
    cpu: '\u25b2',
    vitoria: '\u2605',
    derrota: '\u2716'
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
      if (geracaoEsperada !== geracao) {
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

  /* ---------- Áudio ---------- */

  /**
   * Toca um efeito sonoro sem nunca interromper o jogo.
   * @param {string} nome Nome do efeito em `GameSound`.
   */
  function tocarSom(nome) {
    if (!SOM || typeof SOM.tocar !== 'function') {
      return;
    }
    try {
      SOM.tocar(nome);
    } catch (erro) {
      // O jogo continua normalmente mesmo sem áudio.
    }
  }

  /**
   * Desbloqueia o áudio do navegador dentro de um gesto do usuário.
   */
  function desbloquearAudio() {
    if (!SOM || typeof SOM.desbloquear !== 'function') {
      return;
    }
    try {
      SOM.desbloquear();
    } catch (erro) {
      // Sem Web Audio: segue o jogo.
    }
  }

  /**
   * Sincroniza o botão de som com o estado exposto por `GameSound`.
   */
  function atualizarBotaoSom() {
    if (!el.botaoSom) {
      return;
    }
    const suportado = Boolean(SOM && typeof SOM.disponivel === 'function' && SOM.disponivel());
    el.botaoSom.hidden = !suportado;
    if (!suportado) {
      return;
    }
    const mudo = Boolean(SOM.estaMudo());
    el.botaoSom.dataset.mudo = mudo ? 'true' : 'false';
    el.botaoSom.setAttribute('aria-pressed', mudo ? 'true' : 'false');
    el.rotuloSom.textContent = mudo ? 'Som mudo' : 'Som ligado';
  }

  /**
   * Alterna o mudo e atualiza o botão.
   */
  function aoClicarBotaoSom() {
    if (!SOM || typeof SOM.alternarMudo !== 'function') {
      return;
    }
    desbloquearAudio();
    SOM.alternarMudo();
    atualizarBotaoSom();
  }

  /* ---------- Montagem do tabuleiro ---------- */

  /**
   * Cria os rótulos de eixo e as células (botões) de um tabuleiro.
   * @param {HTMLElement} conteiner Elemento que recebe a grade.
   * @param {number} tamanho Dimensão do tabuleiro.
   * @param {boolean} interativo `true` para o Radar Inimigo.
   * @returns {HTMLElement[][]} Matriz de botões indexada por `[y][x]`.
   */
  function montarTabuleiro(conteiner, tamanho, interativo) {
    conteiner.textContent = '';
    const grade = [];

    const canto = documento.createElement('span');
    canto.className = 'rotulo-eixo rotulo-eixo--canto';
    canto.setAttribute('aria-hidden', 'true');
    conteiner.appendChild(canto);

    for (let x = 0; x < tamanho; x += 1) {
      const rotuloColuna = documento.createElement('span');
      rotuloColuna.className = 'rotulo-eixo rotulo-eixo--coluna';
      rotuloColuna.setAttribute('aria-hidden', 'true');
      rotuloColuna.textContent = LETRAS_COLUNAS.charAt(x);
      conteiner.appendChild(rotuloColuna);
    }

    for (let y = 0; y < tamanho; y += 1) {
      const rotuloLinha = documento.createElement('span');
      rotuloLinha.className = 'rotulo-eixo rotulo-eixo--linha';
      rotuloLinha.setAttribute('aria-hidden', 'true');
      rotuloLinha.textContent = String(y + 1);
      conteiner.appendChild(rotuloLinha);
      grade[y] = [];

      for (let x = 0; x < tamanho; x += 1) {
        const botao = documento.createElement('button');
        botao.type = 'button';
        botao.className = 'celula';
        botao.dataset.x = String(x);
        botao.dataset.y = String(y);
        botao.tabIndex = -1;

        if (interativo) {
          botao.addEventListener('click', aoClicarCelulaInimiga);
          botao.addEventListener('keydown', aoTeclarCelula);
          botao.addEventListener('focus', aoFocarCelula);
        } else {
          botao.disabled = true;
        }

        conteiner.appendChild(botao);
        grade[y][x] = botao;
      }
    }

    return grade;
  }

  /**
   * Monta os dois tabuleiros de acordo com o tamanho informado pelo motor.
   * @param {number} tamanho Dimensão do tabuleiro.
   */
  function montarTabuleiros(tamanho) {
    celulasJogador = montarTabuleiro(el.tabuleiroJogador, tamanho, false);
    celulasInimigo = montarTabuleiro(el.tabuleiroInimigo, tamanho, true);
    focoX = 0;
    focoY = 0;
    atualizarTabIndex();
  }

  /* ---------- Estado e renderização ---------- */

  /**
   * Informa se o jogador pode disparar neste instante.
   * @returns {boolean} `true` quando é a vez do jogador e não há animação em curso.
   */
  function podeDisparar() {
    return Boolean(estado) && estado.fase === 'jogando' && estado.vezDe === 'jogador' && !ocupado;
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
   * Atualiza as células do Meu Radar (frota do jogador).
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
   * Atualiza quais células inimigas estão jogáveis e seus atributos de acessibilidade.
   */
  function atualizarInteratividade() {
    if (!estado || !celulasInimigo.length) {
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
  function atualizarTabIndex() {
    for (let y = 0; y < celulasInimigo.length; y += 1) {
      for (let x = 0; x < celulasInimigo[y].length; x += 1) {
        const botao = celulasInimigo[y][x];
        botao.tabIndex = (x === focoX && y === focoY) ? 0 : -1;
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
    atualizarTabIndex();
    botao.focus();
  }

  /**
   * Define o visual e o texto do indicador de turno.
   * @param {'jogador'|'cpu'|'fim'} variacao Tema visual do indicador.
   * @param {string} rotulo Rótulo curto.
   * @param {string} texto Mensagem principal.
   */
  function definirStatusTurno(variacao, rotulo, texto) {
    el.indicadorTurno.classList.remove('turno--jogador', 'turno--cpu', 'turno--fim');
    el.indicadorTurno.classList.add('turno--' + variacao);
    el.rotuloTurno.textContent = rotulo;
    el.textoTurno.textContent = texto;
  }

  /**
   * Reflete o estado atual do turno no indicador principal.
   */
  function atualizarTurno() {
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
    const item = documento.createElement('li');
    item.className = 'nave-chip ' + opcoes.classe;

    const farol = documento.createElement('span');
    farol.className = 'nave-chip__farol';
    farol.setAttribute('aria-hidden', 'true');

    const nome = documento.createElement('span');
    nome.className = 'nave-chip__nome';
    nome.textContent = opcoes.nome;

    const situacao = documento.createElement('span');
    situacao.className = 'nave-chip__estado';
    situacao.textContent = opcoes.estado;

    if (opcoes.pips) {
      const pips = documento.createElement('span');
      pips.className = 'nave-chip__pips';
      pips.setAttribute('aria-hidden', 'true');
      opcoes.pips.forEach(function (classePip) {
        const pip = documento.createElement('span');
        pip.className = classePip;
        pips.appendChild(pip);
      });
      situacao.appendChild(pips);
    }

    item.appendChild(farol);
    item.appendChild(nome);
    item.appendChild(situacao);
    return item;
  }

  /**
   * Atualiza o placar de naves dos dois lados e os contadores.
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
   * Redesenha toda a interface a partir do estado atual do motor.
   */
  function renderizar() {
    if (!estado) {
      return;
    }
    renderizarTabuleiroJogador(estado);
    renderizarTabuleiroInimigo(estado);
    renderizarPlacar(estado);
    atualizarInteratividade();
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
    const item = documento.createElement('li');
    item.className = 'log__item log__item--' + tipo;

    const marca = documento.createElement('span');
    marca.className = 'log__simbolo';
    marca.setAttribute('aria-hidden', 'true');
    marca.textContent = simbolo;

    const corpo = documento.createElement('span');
    corpo.className = 'log__texto';
    corpo.textContent = texto;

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
    if (prefereMovimentoReduzido() || !botaoAlvo) {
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

    const projetil = documento.createElement('span');
    projetil.className = 'projetao projetao--' + lado;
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

  /* ---------- Registro de eventos ---------- */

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

  /* ---------- Estatísticas e modal ---------- */

  /**
   * Calcula turnos, tiros e precisão do jogador a partir do estado final.
   * @returns {{turnos: number, tiros: number, precisao: number}} Estatísticas da partida.
   */
  function calcularEstatisticas() {
    let tiros = 0;
    let acertos = 0;
    const tabuleiro = estado.cpu.tabuleiro;
    for (let y = 0; y < tabuleiro.length; y += 1) {
      for (let x = 0; x < tabuleiro[y].length; x += 1) {
        const valor = tabuleiro[y][x];
        if (valor === 'erro' || valor === 'acerto') {
          tiros += 1;
        }
        if (valor === 'acerto') {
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
   * Exibe o modal de fim de partida com estatísticas e gerencia o foco.
   */
  function abrirModalFim() {
    if (!estado || estado.fase !== 'fim') {
      return;
    }
    const venceu = estado.vencedor === 'jogador';
    const estatisticas = calcularEstatisticas();

    modalAberto = true;
    el.modal.classList.toggle('modal--derrota', !venceu);
    el.modalSelo.textContent = venceu ? 'Missão cumprida' : 'Sinal perdido';
    el.modalTitulo.textContent = venceu ? 'Vitória!' : 'Derrota';
    el.modalResumo.textContent = venceu
      ? 'Você localizou e destruiu toda a frota inimiga. O setor está seguro.'
      : 'A frota inimiga encontrou todas as suas naves. Reagrupe e tente outra vez.';
    el.statTurnos.textContent = String(estatisticas.turnos);
    el.statTiros.textContent = String(estatisticas.tiros);
    el.statPrecisao.textContent = estatisticas.precisao + '%';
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
    el.sobreposicao.hidden = true;
    el.pagina.inert = false;
    if (estado && estado.fase === 'fim') {
      focarCelulaInimiga(focoX, focoY);
    }
  }

  /**
   * Mantém o foco preso ao modal e trata a tecla Escape.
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
    const focaveis = [el.botaoReiniciar, el.botaoFechar];
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const ativo = documento.activeElement;
    if (evento.shiftKey) {
      if (ativo === primeiro || ativo === el.modal || !el.modal.contains(ativo)) {
        evento.preventDefault();
        ultimo.focus();
      }
    } else if (ativo === ultimo || !el.modal.contains(ativo)) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  /**
   * Encerra a partida: atualiza a tela, registra o resultado e agenda o modal.
   * @param {number} geracaoAtual Geração da partida encerrada.
   */
  function finalizarPartida(geracaoAtual) {
    ocupado = true;
    estado = MOTOR.obterEstado();
    renderizar();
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
    if (geracaoAtual !== geracao) {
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
    atualizarTabIndex();
    atualizarInteratividade();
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
    if (geracaoAtual !== geracao) {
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
    if (geracaoAtual !== geracao) {
      return;
    }
    ocupado = true;
    atualizarInteratividade();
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

  /* ---------- Eventos de célula e teclado ---------- */

  /**
   * Trata o clique em uma célula do Radar Inimigo.
   * @param {MouseEvent} evento Evento de clique.
   */
  function aoClicarCelulaInimiga(evento) {
    const botao = evento.currentTarget;
    const x = Number(botao.dataset.x);
    const y = Number(botao.dataset.y);
    focoX = x;
    focoY = y;
    atualizarTabIndex();
    tentarDisparo(x, y);
  }

  /**
   * Atualiza a posição do foco quando uma célula inimiga recebe foco.
   * @param {FocusEvent} evento Evento de foco.
   */
  function aoFocarCelula(evento) {
    const botao = evento.currentTarget;
    focoX = Number(botao.dataset.x);
    focoY = Number(botao.dataset.y);
    atualizarTabIndex();
  }

  /**
   * Navega entre células do Radar Inimigo com as setas do teclado.
   * @param {KeyboardEvent} evento Evento de teclado.
   */
  function aoTeclarCelula(evento) {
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

  /* ---------- Nova partida ---------- */

  /**
   * Reinicia a partida, cancelando temporizadores e animações pendentes.
   * @param {Object} [opcoes] Opções de reinício.
   * @param {boolean} [opcoes.focar] `true` para levar o foco ao Radar Inimigo.
   */
  function reiniciarPartida(opcoes) {
    const focar = Boolean(opcoes && opcoes.focar);
    cancelarFluxo();
    cancelarLimpezas();
    limparProjeteis();
    geracao += 1;
    ocupado = false;
    modalAberto = false;
    el.sobreposicao.hidden = true;
    el.pagina.inert = false;
    estado = MOTOR.novoJogo();
    const tamanho = estado.tamanho || TAMANHO_PADRAO;
    if (tamanho !== tamanhoAtual || !celulasInimigo.length) {
      tamanhoAtual = tamanho;
      montarTabuleiros(tamanho);
    }
    focoX = 0;
    focoY = 0;
    atualizarTabIndex();
    el.log.textContent = '';
    renderizar();
    adicionarLog('sistema', SIMBOLOS_LOG.sistema, 'Sistemas online. Nova partida iniciada: sua vez de disparar.');
    if (focar) {
      focarCelulaInimiga(0, 0);
    }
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
    el.botaoNovaPartida = documento.getElementById('botao-nova-partida');
    el.tabuleiroJogador = documento.getElementById('tabuleiro-jogador');
    el.tabuleiroInimigo = documento.getElementById('tabuleiro-inimigo');
    el.contadorJogador = documento.getElementById('contador-jogador');
    el.totalJogador = documento.getElementById('total-jogador');
    el.contadorInimigo = documento.getElementById('contador-inimigo');
    el.totalInimigo = documento.getElementById('total-inimigo');
    el.navesJogador = documento.getElementById('naves-jogador');
    el.navesInimigo = documento.getElementById('naves-inimigo');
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
      reiniciarPartida({ focar: false });
    });
    el.botaoReiniciar.addEventListener('click', function () {
      reiniciarPartida({ focar: true });
    });
    el.botaoFechar.addEventListener('click', fecharModalFim);
    el.botaoSom.addEventListener('click', aoClicarBotaoSom);
    el.sobreposicao.addEventListener('click', function (evento) {
      if (evento.target === el.sobreposicao) {
        fecharModalFim();
      }
    });
    el.sobreposicao.addEventListener('keydown', aoTeclarNoModal);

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
    ligarEventos();
    atualizarBotaoSom();

    estado = MOTOR.obterEstado();
    if (!estado) {
      mostrarFalhaMotor();
      return;
    }
    tamanhoAtual = estado.tamanho || TAMANHO_PADRAO;
    montarTabuleiros(tamanhoAtual);
    renderizar();
    adicionarLog('sistema', SIMBOLOS_LOG.sistema, 'Sistemas online. Sua vez: escolha uma coordenada no Radar Inimigo.');
  }

  if (documento.readyState === 'loading') {
    documento.addEventListener('DOMContentLoaded', iniciar, { once: true });
  } else {
    iniciar();
  }
}(window, document));
