# Capa na Hora — Futebol

Jogo de futebol em 3D, com câmera de TV, que roda no navegador (computador ou celular) sem instalar nada.
Em *Opções → Visual* dá para trocar para o modo 2D clássico, com visão de cima. Se o aparelho não tiver WebGL, o jogo usa o 2D sozinho.

Cada partida acontece num horário diferente (tarde de sol, fim de tarde ou noite com refletores), e com chuva o céu fecha.
O estádio tem dois anéis de arquibancada com torcida que pula no gol, placas de LED, telão com o placar e bancos de reservas.
Os uniformes variam de clube para clube (liso, listrado, faixa, diagonal ou meio a meio), com nome e número nas costas.
No gol, a rede balança, cai confete e a câmera desce para a comemoração. No pênalti, a câmera fica atrás do batedor.
Em *Opções → Gráficos 3D* dá para escolher Alto, Médio ou Baixo. No automático, o celular usa o Médio.
Para jogar, abra `futebol/index.html` direto no navegador ou publique a pasta (por exemplo, no GitHub Pages).

## Ligas

Em *Opções → Liga* dá para escolher entre duas ligas:

- **Brasileirão Série A 2026** (padrão): os 20 clubes, com as cores e o desenho reais das camisas,
  e cerca de 30 jogadores reais por elenco, com nome, número, posição, idade e nacionalidade.
  A força de cada time segue a tabela final de 2026, e a carreira tem 38 rodadas.
- **Liga Capa na Hora**: 8 clubes e jogadores fictícios, com 14 rodadas.

Os árbitros são fictícios nas duas ligas. Os elencos vêm da Wikipédia (dezembro de 2026).
Os overalls são estimativas próprias, não números oficiais de nenhum jogo, e as idades e
as posições detalhadas (lateral ou zagueiro, volante ou meia) são aproximadas.
O jogo não usa escudos nem fotos.

A aparência de cada jogador real começa sorteada. Para deixá-lo parecido com a pessoa, use o
**Editor de jogadores** (no menu principal). Lá dá para mudar nome, número, posição, overall,
idade, cor da pele, corte e cor do cabelo, barba e altura, vendo o boneco 3D girar.
As edições ficam salvas no navegador, e o botão *Exportar* gera um texto para levar a outro aparelho
(*Importar*). Uma carreira já começada guarda o elenco da data em que foi criada.

## Modos

- **Partida Rápida**: escolha os times e jogue com um deles, apite o jogo ou só assista.
- **Carreira de Técnico**: escolha um clube da liga. Monte a escalação e a formação,
  compre e venda jogadores e cuide do caixa e da confiança da diretoria, que define uma meta de posição.
  Cada jogo pode ser jogado (você controla o time) ou simulado.
- **Carreira de Jogador**: crie um jogador de 18 anos num clube pequeno. Você controla só ele;
  use *Pedir bola* para chamar o passe. Notas boas dão XP, o XP vira treino de atributos,
  e as boas fases trazem propostas de clubes maiores. Se não for titular, entra no banco aos 60'.
- **Carreira de Árbitro**: você controla o juiz. Posicione-se bem e decida os lances
  (Seguir, Vantagem, Falta, Amarelo, Vermelho ou Simulação). Nota boa leva à promoção:
  Várzea → Estadual → Série B → Série A → Elite Internacional.

## Mecânicas novas

| Mecânica | Como funciona |
|---|---|
| **Embalo e Hora H** | Passes certos, desarmes, defesas e escanteios enchem o Embalo. Sofrer gol dá um bônus de raça. Com a barra cheia, a Hora H deixa o time 12 s mais rápido e preciso, sem cansar. |
| **Cartas táticas** | Antes do jogo, escolha 3 de 6 cartas (Pressão Alta, Retranca, Contra-ataque, Toque de Bola, Chuveirinho, Catimba). Cada uma vale por 60 s e só pode ser usada uma vez. O técnico adversário também usa as dele. |
| **Árbitro em campo** | O juiz corre pelo campo e só marca o que vê: a distância e os jogadores na frente atrapalham a visão. Cada árbitro tem rigor, visão e às vezes é caseiro, e você vê esse perfil antes do jogo. |
| **Simulação** | Atacantes às vezes se jogam. Com a carta Catimba isso acontece muito mais, e um árbitro rigoroso pode dar amarelo. |
| **Temperatura do jogo** | Faltas não marcadas e erros de arbitragem esquentam o jogo, e as entradas ficam mais duras. |
| **Clima** | Na chuva a bola corre mais, o domínio fica difícil e o carrinho desliza longe. O vento desvia bolas pelo alto. |
| **Chute colocado** | Segure *Correr* ao soltar o chute: a bola sai com efeito e faz a curva para o canto. |
| **De primeira** | Aperte passe ou chute com a bola chegando para bater de primeira. |
| **Fôlego** | Correr cansa, e jogador cansado fica mais lento e menos preciso. |

## Controles

| Ação | Teclado | Toque |
|---|---|---|
| Mover | WASD / Setas | Analógico |
| Passe (toque) / Lançamento (segurar) / Desarme | J ou Z | PASSE |
| Chute (segurar e soltar) / Carrinho | K ou X | CHUTE |
| Correr / chute colocado | L ou Shift | CORRE |
| Trocar jogador / Pedir bola | Espaço ou Q | TROCAR / PEDIR |
| Hora H | E | ⚡ |
| Cartas táticas | 1, 2, 3 | Ícones no topo |
| Decisões do árbitro | 1 a 6 | Botões do painel |
| Pausa | Esc ou P | ❚❚ |

Controle de videogame também funciona: A passa, B chuta, RT/RB corre, LB troca, Y ativa a Hora H.

## Código

Tudo em JavaScript puro, sem build. Os scripts são carregados em ordem pelo `index.html`:

- `js/util.js`: funções utilitárias.
- `js/data.js`: campo, liga fictícia, nomes, formações, cartas, clima, árbitros e edições do editor.
- `js/data_br2026.js`: clubes e elencos do Brasileirão 2026.
- `js/match.js`: motor da partida (física da bola, posse, chutes, passes, faltas, impedimento, árbitro, regras).
- `js/ai.js`: IA dos jogadores, do goleiro e do técnico (cartas e Hora H).
- `js/render3d.js`: estádio, jogadores animados, bola e câmera em 3D (Three.js).
- `js/render.js`: visão 2D clássica, HUD e textos sobre a cena 3D.
- `js/vendor/three.min.js`: Three.js r149 (licença MIT), incluído no projeto para funcionar sem internet.
- `js/input.js`: teclado, toque, gamepad e sons sintetizados.
- `js/career.js`: liga, simulação, evolução dos jogadores e salvamento (`localStorage`).
- `js/ui.js`: menus e telas das carreiras.
- `js/main.js`: laço principal.

O motor da partida não depende do navegador. Dá para rodar partidas IA × IA no Node,
carregando `util`, `data`, `ai` e `match`, para testar o equilíbrio.
