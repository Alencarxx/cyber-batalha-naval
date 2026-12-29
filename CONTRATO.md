# Contrato técnico: Cyber-Batalha Naval

Jogo web (jogador contra IA), tabuleiro 8x8, tema neon futurista, 100% no navegador, sem dependências
externas (nada de CDN, fontes remotas, npm ou build). Precisa funcionar abrindo `index.html` direto do
disco (`file://`), portanto **sem ES modules** e sem `fetch`.

## Donos dos arquivos

| Branch / worker | Arquivos (só estes) |
| --- | --- |
| jogo-regras | `engine.js` |
| jogo-layout | `index.html`, `style.css`, `ui.js`, `sound.js` |
| jogo-testes | `testes.html`, `testes.js` |

README, licença, CI e demais arquivos são do coordenador.

## Padrões de código

`'use strict'`, IIFE (um único global por arquivo), `const`/`let`, 2 espaços, aspas simples, ponto e
vírgula, JSDoc nas funções públicas, sem números mágicos, sem `console.log` sobrando. Nomes e textos
em português. Sem `innerHTML` com dados dinâmicos.

## `window.GameEngine` (engine.js)

Deve funcionar no navegador e no Node (testes em CI):

```js
(function (root) { /* ... */ root.GameEngine = Object.freeze({ novoJogo, atirarJogador, turnoIA, obterEstado }); })
(typeof window !== 'undefined' ? window : globalThis);
```

A engine é pura: sem DOM, sem timers, sem som. Já inicia uma partida ao ser carregada.
A interface usa **somente** estes 4 métodos.

Coordenadas: `x` = coluna `0..7`, `y` = linha `0..7`. Acesso à grade: `tabuleiro[y][x]`.

### `novoJogo(opcoes?) -> Estado`

`opcoes.random`: função opcional que devolve número em `[0, 1)` (padrão `Math.random`), usada no
posicionamento e na IA, para testes determinísticos. O jogador sempre começa.

### `obterEstado() -> Estado` (cópia profunda; alterar o retorno não afeta o jogo)

```js
{
  tamanho: 8,
  fase: 'jogando' | 'fim',
  vencedor: null | 'jogador' | 'cpu',
  vezDe: 'jogador' | 'cpu' | null,   // null quando fase === 'fim'
  turno: 1,                          // +1 a cada turnoIA() concluído
  jogador: Lado,                     // MINHA frota; recebe os tiros da CPU
  cpu: Lado                          // frota INIMIGA; recebe os tiros do jogador
}
Lado = { tabuleiro: Celula[8][8], naves: Nave[], navesRestantes: number }
Celula = 'agua' | 'nave' | 'erro' | 'acerto'   // navio afundado continua 'acerto'
Nave = { id: 'n1'..'n4', nome: string, tamanho: number, celulas: [{x, y}], acertos: number, afundada: boolean }
```

A engine expõe também as naves da CPU; a interface **não pode revelá-las** antes de afundadas
(ou do fim da partida).

Frota de cada lado (12 células), horizontal ou vertical, sem sobreposição (encostar é permitido):

| id | nome | tamanho |
| --- | --- | --- |
| n1 | Couraçado Nexus | 4 |
| n2 | Cruzador Pulsar | 3 |
| n3 | Fragata Quasar | 3 |
| n4 | Drone Íon | 2 |

### `atirarJogador(x, y) -> Resultado` e `turnoIA() -> Resultado`

```js
// sucesso
{ ok: true, x, y, acerto: boolean, afundou: Nave | null, fim: boolean, vencedor: null | 'jogador' | 'cpu' }
// recusa (o estado NÃO muda)
{ ok: false, motivo: 'fora_do_tabuleiro' | 'repetido' | 'nao_e_sua_vez' | 'jogo_encerrado' }
```

- Valores não inteiros ou fora de `0..7` => `'fora_do_tabuleiro'`.
- Precedência das recusas: `jogo_encerrado`, `nao_e_sua_vez`, `fora_do_tabuleiro`, `repetido`.
- Alternância estrita: um tiro válido passa a vez, acertando ou não.

### IA

Não trapaceia: decide só com o histórico dos próprios tiros e os afundamentos anunciados. Caça com
padrão de paridade/probabilidade; ao acertar, persegue os vizinhos e depois segue a linha; lida com
acertos pendentes de navios encostados; nunca repete célula.

## Ordem dos scripts em `index.html`

`engine.js`, `sound.js`, `ui.js`.
