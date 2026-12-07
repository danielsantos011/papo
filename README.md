# 💬 Papo — converse em outros idiomas com IA

**Papo** é um app web para praticar **conversação em idiomas estrangeiros com inteligência artificial**, feito para quem fala português do Brasil. Você conversa por texto ou por voz com uma "pessoa nativa" simpática, que adapta as frases ao seu nível, mantém o papo fluindo com perguntas e **corrige seus erros com explicações em português**.

🌍 **8 idiomas:** francês, espanhol, inglês, italiano, alemão, chinês (com pinyin), russo (com transliteração) e japonês (com romaji). Você escolhe em **Minhas línguas** quais estuda, e o app mostra só essas.
📶 **3 níveis:** iniciante, intermediário e avançado.

---

## ✨ Funcionalidades

### 💬 Modo Conversa
- Chat por **texto** ou **voz** (reconhecimento de fala no idioma escolhido).
- Respostas curtas, adaptadas ao nível, sempre terminando com uma pergunta.
- **Correção gentil** dos erros, com explicação em português.
- Pinyin, romaji ou transliteração abaixo de cada frase em chinês, japonês e russo.
- Botões **🔊 Ouvir** (velocidade normal) e **🐢 Devagar** em cada resposta.
- Histórico salvo no navegador, separado por idioma, com botão **Nova conversa**.

### 🎧 Modo Mãos Livres
Conversa por voz contínua, sem tocar na tela: o microfone escuta, envia sozinho após ~1,5 s de silêncio, o robô responde em voz alta e o microfone reabre quando a fala termina. O app **não escuta enquanto o robô fala** (para ele não ouvir a si mesmo) e mostra o estado atual: *ouvindo / pensando / falando*.

### 🗣️ Modo Pronúncia
Digite uma palavra ou frase (no idioma estudado ou em português) e receba:
1. A **divisão em sílabas**, com a sílaba tônica destacada.
2. Uma **leitura aproximada para brasileiros** (ex.: *bonjour → bon-JUR*).
3. A explicação dos **sons difíceis**, comparando com sons do português.
4. Os **erros mais comuns de brasileiros** naquela palavra.

Dá para ouvir a palavra **devagar**, **sílaba por sílaba** ou em **velocidade normal**, e **gravar sua tentativa**: o app mostra o que entendeu e uma nota de semelhança.

### 🏠 Treino do dia
Uma sessão guiada de ~15 minutos: **revisar as palavras agendadas**, **treinar os próprios erros**, um **ditado** curto e **5 minutos de conversa**, com contador de **dias seguidos**. Etapas sem nada a fazer contam como feitas.

### 🎭 Situações da vida real
Na conversa, o robô assume um papel (garçom, recepcionista, entrevistador de emprego, médico…) e conduz a cena. No fim, **🏁 Terminar e avaliar** dá uma nota de 0 a 10, pontos fortes, o que melhorar e uma frase útil para a situação.

### 📒 Vocabulário (caderno de palavras em vários idiomas)
Um caderno de palavras no formato de uma planilha de estudo, **sem passar pelo português**:
- **Palavra** (substantivos com artigo), **classe**, **traduções nos 2 idiomas-ponte** (francês → inglês e espanhol, espanhol → inglês e francês, inglês → espanhol e francês), **frase de exemplo** com tradução, **anotações** (gênero, plural, conjugação), **status** (Novo / Aprendendo / Dominado) e **data**.
- A IA **preenche sozinha** as traduções, a classe e as anotações, **corrige a sua frase** (ou cria uma) e sugere o artigo.
- **Revisar com repetição espaçada:** cartões que escondem a tradução (ou a palavra). Cada resposta agenda a próxima revisão (amanhã → 3 → 7 → 15 → 30 dias…); quem chega a 30 dias vira *Dominado*.
- **Filtros** por status, **busca** e **Resumo** por idioma × status, com meta diária (5 a 10 palavras), total da semana e dias seguidos.
- **Importa a planilha do Google** (CSV, reconhece as colunas pelo nome e ignora erros `#N/A`), **exporta CSV** para Google Planilhas/Excel e faz **backup** em JSON.
- Integração com os outros modos: **📒 Salvar palavra** direto de uma resposta do chat ou do modo pronúncia, e **"Conversar usando minhas palavras"**, em que o robô puxa assunto com as palavras que você ainda não domina.

### 🏋️ Praticar
- **✏️ Exercícios:** completar lacunas e traduzir a partir das **suas** frases (sem gastar cota da IA) e conjugação de verbos gerada pela IA. A correção aceita só a palavra que falta e mostra, palavra por palavra, o que faltou ou sobrou.
- **🩹 Meus erros:** as correções da conversa e do diário entram sozinhas num caderno, agrupadas por tipo de erro (a IA dá o nome da regra), e viram exercícios novos. Depois de 2 acertos seguidos, o erro é superado.
- **🎧 Ditado:** ouvir e escrever, com destaque de acentos e palavras faltando.
- **🔁 Repetir (shadowing):** ouvir, repetir em voz alta e ver o que foi reconhecido.
- **📓 Diário:** escrever algumas frases por dia e receber o texto corrigido com cada mudança explicada em português.
- **📖 Leitura:** textos curtos no seu nível, sobre o tema que você escolher e usando suas palavras, com perguntas de interpretação, palavras clicáveis para ouvir/salvar e sugestões de conteúdo real gratuito (podcasts e canais) para cada idioma.

---

## 🛠️ Tecnologias

| Camada | Tecnologia |
|---|---|
| Front-end | **Next.js 16** (App Router), **React 19**, **TypeScript**, **CSS Modules** |
| Voz | **Web Speech API** — `SpeechRecognition` (ouvir) e `speechSynthesis` (falar), nativas do navegador |
| IA | **Groq API** (compatível com a da OpenAI) com modelos abertos: `gpt-oss-120b`, `qwen3.8-27b`, `gpt-oss-20b` |
| Hospedagem | **Vercel** (plano gratuito) |

**Custo: R$ 0.** Sem banco de dados e sem serviços pagos: o histórico e o vocabulário ficam no `localStorage` do navegador, e a voz usa recursos nativos do Chrome.

---

## 🧠 Decisões técnicas

- **Chave de API protegida:** o navegador nunca fala direto com o Groq. Tudo passa pela rota `/api/chat` no servidor, que guarda a chave em variável de ambiente.
- **Troca automática de modelo:** se um modelo atinge o limite gratuito (erro 429), o servidor tenta o próximo da lista. Se todos estiverem no limite, o app avisa: *"Limite gratuito de hoje atingido, tente de novo mais tarde."*
- **Economia de cota:** respostas de no máximo 300 tokens, só as últimas 6 mensagens enviadas como contexto e *system prompts* curtos e específicos para cada modo.
- **Proteção por senha:** uma senha simples (comparada de forma segura no servidor) impede que outras pessoas consumam a cota.
- **Saída estruturada:** os prompts pedem um formato previsível (linhas de transliteração, linha de correção, rótulos `SÍLABAS:` / `LEITURA:`), e o front-end separa cada parte para exibir e **falar só o texto no idioma estudado**.
- **Robustez da voz:** tratamento dos problemas conhecidos do Chrome (falas que não avisam o fim, reconhecimento que encerra sozinho, carregamento assíncrono das vozes).
- **Vocabulário reativo sem banco de dados:** um pequeno *store* com `useSyncExternalStore` sobre o `localStorage` mantém a lista, a revisão e o chat sincronizados (inclusive entre abas), e o preenchimento pela IA usa **JSON mode** do Groq.
- **Responsivo, com tema claro**, funcionando no celular e no computador.

---

## 🚀 Como rodar localmente

Pré-requisito: [Node.js](https://nodejs.org) 20 ou superior.

```bash
git clone https://github.com/<seu-usuario>/papo.git
cd papo
npm install
```

Crie um arquivo `.env.local` na raiz com:

```env
GROQ_API_KEY=sua_chave_do_groq        # gratuita em https://console.groq.com
GROQ_MODELS=openai/gpt-oss-120b,qwen/qwen3.8-27b,openai/gpt-oss-20b
APP_PASSWORD=uma_senha_para_o_app
```

E rode:

```bash
npm run dev
```

Abra **http://localhost:3000** no **Chrome** (o navegador com melhor suporte à voz).

---

## 📁 Estrutura

```
app/
  api/chat/route.ts      → conversa e pronúncia (chama o Groq)
  api/vocab/route.ts     → preenchimento do vocabulário pela IA (JSON)
  api/practice/route.ts  → exercícios, diário, leitura e avaliação (JSON)
  api/auth/route.ts      → verificação da senha
  page.tsx, layout.tsx   → página principal
components/
  PapoApp.tsx            → cabeçalho, idioma, nível e abas
  ChatMode.tsx           → chat, ditado e modo mãos livres
  PronunciationMode.tsx  → análise de pronúncia e gravação
  AudioButtons.tsx       → botões de áudio
  TodayMode.tsx          → treino do dia
  PracticeMode.tsx       → exercícios, erros, ditado, repetição, diário e leitura
  VocabMode.tsx          → vocabulário: lista, revisão espaçada e resumo
  SaveWordButton.tsx     → "Salvar palavra" no chat e na pronúncia
  PasswordGate.tsx       → tela de senha
lib/
  languages.ts           → idiomas, níveis e personagens
  speech.ts              → reconhecimento e síntese de voz
  format.ts              → leitura das respostas da IA
  vocab.ts               → caderno de vocabulário, repetição espaçada, CSV e backup
  notebook.ts            → caderno de erros, diário e registro dos treinos
  diff.ts                → correção palavra por palavra (LCS)
  store.ts               → listas reativas no localStorage
  server/                → prompts, chamada ao Groq e senha
```

---

Feito com ☕ e muita vontade de aprender idiomas.
