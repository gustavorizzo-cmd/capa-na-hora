# Jarvis independente

Seu assistente pessoal rodando **só no seu computador**: sem API paga, sem chave, sem conta e sem custo.
Ele precisa apenas do Python, que é gratuito.

O que ele faz:

- **Tarefas e lembretes** por texto ou voz ("me lembra de tomar remédio daqui a 2 horas"). Os avisos aparecem no canto da tela mesmo com a janela do Jarvis fechada.
- **Google Agenda**: lê seus compromissos, avisa antes de cada um e abre o Google Agenda já preenchido quando você pede para marcar algo.
- **Blender**: cria objetos, cenas prontas e textos 3D, pinta, gira, renderiza e salva.
- **Roblox Studio**: cria obby, moedas com placar, lava, trampolim, porta, teleporte, checkpoint, pulo duplo e outros.
- **Abre programas e sites**: Blender, Roblox Studio, calculadora, YouTube, Gmail, pesquisa no Google e outros.

---

## 1. Instalar (uma vez só)

1. **Instale o Python** (gratuito) em <https://www.python.org/downloads/>.
   - No Windows, na primeira tela do instalador, **marque "Add python.exe to PATH"**.
   - No Mac, se o sistema pedir para instalar as "ferramentas de linha de comando", aceite.
2. **Baixe a pasta `jarvis-independente`** e guarde onde quiser (por exemplo, em Documentos).
3. **Abra o Jarvis**:
   - **Windows**: dois cliques em `Jarvis.bat`.
   - **Mac**: clique com o botão direito em `Jarvis.command` → **Abrir** (só na primeira vez; depois é dois cliques).
   - **Linux**: rode `./jarvis.sh`.

Abre uma janela do Jarvis (no Edge ou no Chrome). Na primeira vez ele pergunta seu nome.

> Para o Jarvis ligar sozinho quando o computador ligar: **Ajustes → "Ligar o Jarvis junto com o computador"**.

## 2. Voz

- Clique no 🎙 (ou aperte **Ctrl+Espaço**) e fale. Na primeira vez, permita o microfone.
- **Escuta contínua** (Ajustes): o Jarvis fica ouvindo e obedece quando a frase começa com **"Jarvis, …"**. Exemplo: "Jarvis, o que tenho hoje?"
- A voz funciona no **Chrome** e no **Edge**. O reconhecimento de fala desses navegadores usa a internet (serviço do Google ou da Microsoft). Se preferir, é só digitar.
- O Jarvis responde falando. Para trocar a voz ou desligar a fala, vá em Ajustes.

## 3. Google Agenda

1. Abra o Google Agenda **no computador**: <https://calendar.google.com>.
2. ⚙ **Configurações** → na esquerda, clique na **sua agenda** → **Integrar agenda**.
3. Copie o **"Endereço secreto no formato iCal"**.
4. No Jarvis: **Ajustes → Google Agenda** → cole o endereço.

Pronto. O ponto "Agenda" no topo fica verde. Exemplos do que dá para pedir:

- "minha agenda de hoje", "agenda de amanhã", "próximo compromisso"
- "marca na agenda dentista sexta às 10h": abre o Google Agenda com tudo preenchido, e você só clica em **Salvar**.

Esse endereço dá acesso de leitura à sua agenda: não mostre para ninguém. Ele fica salvo só no seu computador.
Eventos novos podem levar alguns minutos para aparecer no Jarvis, porque o Google atualiza esse endereço com atraso.

## 4. Blender

Diga ou escreva **"abre o Blender"**. O Jarvis abre o Blender já conectado a ele, e o ponto "Blender" fica verde.
Depois comece as frases com **"Blender, …"**:

| Peça | Exemplo |
|---|---|
| Objetos | "Blender, cria um cubo vermelho" · "3 esferas azuis grandes" · "um macaco dourado metálico" |
| Cenas prontas | "faz um boneco de neve" · "uma casa" · "uma árvore" · "um foguete" · "um sistema solar" · "uma mesa" |
| Texto 3D | "escreve "Feliz Natal" em vermelho" |
| Mudar | "pinta o cubo 2 de verde" · "aumenta a esfera" · "gira o macaco 90 graus" · "sobe o cone" · "apaga o cilindro" |
| Cena | "o que tem na cena" · "limpa a cena" · "renderiza" · "salva" |

Os arquivos salvos e as imagens renderizadas ficam em `Jarvis/blender`, dentro da sua pasta de usuário.

- **Se o Jarvis não achar o Blender**: cole o caminho do programa em Ajustes (ex.: `C:\Program Files\Blender Foundation\Blender 4.2\blender.exe`).
- **Para o Blender ficar sempre conectado**, mesmo aberto sem o Jarvis: no Blender, **Editar → Preferências → Complementos → Instalar…**, escolha `pontes/blender_jarvis.py` e ative **"Jarvis (ponte)"**.

## 5. Roblox Studio

Diga **"abre o Roblox Studio"**. O Jarvis instala o plugin dele e abre o Studio. Abra um lugar (place).
Na primeira vez, o Studio pergunta se o plugin **Jarvis** pode acessar **localhost**: clique em **Permitir**.
Depois comece as frases com **"Roblox, …"**:

- "Roblox, cria um obby": 10 plataformas, checkpoints, uma plataforma que some e lava embaixo
- "coloca 10 moedas": moedas que giram e contam pontos no placar
- "cria uma lava" · "cria um trampolim" · "cria um acelerador" · "plataforma que some"
- "cria uma porta" (abre com clique) · "cria um teleporte" · "cria um checkpoint"
- "pulo duplo" · "correr com shift" · "dia e noite" · "deixa de noite"
- "cria 5 blocos azuis de neon" · "uma parede de tijolo" · "um chão de grama" · "uma bola vermelha solta"
- "desfaz" · "apaga tudo que você criou"

Tudo aparece na frente da câmera do Studio e entra no histórico (Ctrl+Z desfaz).
O botão **Jarvis** na barra de plugins liga e desliga a conexão.

- **Se o ponto "Roblox" não ficar verde**: confira se há um lugar aberto. Em Ajustes, clique em "Instalar o plugin do Roblox Studio" e reabra o Studio.
- Se mesmo assim não conectar: no Studio, **Configurações do jogo → Segurança → "Permitir solicitações HTTP"**.

## 6. Tarefas e lembretes

- "me lembra de beber água daqui a 30 minutos" · "pagar a luz sexta às 9h" · "reunião amanhã às 3 da tarde"
- "academia toda segunda às 7h" · "beber água todo dia às 10h" · "aniversário da mãe 15/03"
- "o que tenho hoje?" · "minhas tarefas" · "o que está atrasado?"
- "concluí a conta de luz" · "feito 2" · "apaga a reunião" · "adia o remédio em 30 minutos"
- "abre o YouTube" · "abre a calculadora" · "pesquisa receita de bolo" · "toca lofi no youtube"

## 7. Onde ficam seus dados

Tudo fica numa pasta **`Jarvis`** dentro da sua pasta de usuário (no Windows, `C:\Users\<você>\Jarvis`):

- `dados.json`: tarefas e ajustes
- `config.json`: a senha interna que só a janela do Jarvis e o plugin do Roblox conhecem
- `blender/`: arquivos e imagens do Blender

O Jarvis só aceita conexões do próprio computador. Sites abertos no navegador não conseguem dar ordens a ele.

## 8. Problemas comuns

- **Clico no `Jarvis.bat` e nada acontece**: abra `Jarvis (diagnostico).bat` para ver a mensagem de erro.
- **"A porta 8765 está ocupada"**: outro programa usa essa porta. Reinicie o computador e tente de novo.
- **Os avisos não aparecem no Windows**: Configurações → Sistema → Notificações → deixe ligadas as notificações do **Windows PowerShell** e desligue o "Não incomodar".
- **Desligar o Jarvis**: diga ou escreva **"desliga o Jarvis"**. (Fechar só a janela não desliga: ele continua avisando os lembretes.)
