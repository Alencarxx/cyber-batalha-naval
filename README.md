# Cyber-Batalha Naval

Batalha naval futurista, com visual neon, contra uma IA que caça sua frota. Roda inteiramente no
navegador: sem instalação, sem build e sem dependências.

**Jogar online:** https://alencarxx.github.io/cyber-batalha-naval/

## Como jogar

1. Abra o link acima, ou baixe o repositório e abra `index.html`.
2. Clique em uma célula do **Radar Inimigo** para disparar.
3. A IA responde no **Meu Radar**.
4. Vence quem afundar primeiro as 4 naves adversárias em um tabuleiro 8x8.

| Nave | Tamanho |
| --- | --- |
| Couraçado Nexus | 4 |
| Cruzador Pulsar | 3 |
| Fragata Quasar | 3 |
| Drone Íon | 2 |

## Testes

- No navegador: abra `testes.html`.
- No terminal (Node 20+): `node testes.js`.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `engine.js` | Regras e IA (`window.GameEngine`), sem acesso ao DOM |
| `index.html`, `style.css`, `ui.js` | Interface |
| `sound.js` | Efeitos sonoros sintetizados com Web Audio |
| `testes.html`, `testes.js` | Testes do motor |
| `CONTRATO.md` | Contrato entre motor, interface e testes |

## Licença

[MIT](LICENSE)
