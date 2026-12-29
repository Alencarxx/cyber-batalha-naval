# Cyber-Batalha Naval

Batalha naval futurista, com visual neon, contra uma IA que caça sua frota. Roda inteiramente no
navegador: sem instalação, sem build e sem dependências.

**Jogar online:** https://alencarxx.github.io/cyber-batalha-naval/

## Como jogar

1. Abra o link acima, ou baixe o repositório e abra `index.html`.
2. Escolha a dificuldade e posicione sua frota (ou sorteie). A tecla `R` gira a nave.
3. Clique em **Iniciar batalha** e dispare nas células do **Radar Inimigo**.
4. A IA responde no **Meu Radar**.
5. Vence quem afundar primeiro as 4 naves adversárias em um tabuleiro 8x8.

O placar por dificuldade fica salvo no navegador. Música e efeitos têm botões para desligar.

| Dificuldade | Como a IA joga |
| --- | --- |
| Fácil | atira ao acaso e às vezes persegue um acerto |
| Médio | caça em xadrez e persegue navios atingidos |
| Difícil | calcula onde os navios restantes ainda podem estar |

| Nave | Tamanho |
| --- | --- |
| Couraçado Nexus | 4 |
| Cruzador Pulsar | 3 |
| Fragata Quasar | 3 |
| Drone Íon | 2 |

## Testes

- No navegador: abra `testes.html`.
- No terminal (Node 20+): `node testes.js` e `node testes-placar.js`.

## Estrutura

| Arquivo | Responsabilidade |
| --- | --- |
| `engine.js` | Regras e IA (`window.GameEngine`), sem acesso ao DOM |
| `index.html`, `style.css`, `ui.js` | Interface |
| `preparacao.js` | Posicionamento da frota antes da batalha |
| `placar.js` | Placar por dificuldade em `localStorage` |
| `sound.js` | Efeitos e música sintetizados com Web Audio |
| `testes.html`, `testes.js`, `testes-placar.js` | Testes |
| `CONTRATO.md` | Contrato entre motor, interface e testes |

## Licença

[MIT](LICENSE)
