# 💬 Papo — converse em outros idiomas com IA

**Papo** é um app web para praticar **conversação em idiomas estrangeiros com inteligência artificial**, feito para quem fala português do Brasil. Você conversa por texto ou por voz com uma "pessoa nativa" simpática, que adapta as frases ao seu nível, mantém o papo fluindo com perguntas e **corrige seus erros com explicações em português**.

🌍 **8 idiomas:** francês, espanhol, inglês, italiano, alemão, chinês (com pinyin), russo (com transliteração) e japonês (com romaji).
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

---

## 🛠️ Tecnologias

| Camada | Tecnologia |
|---|---|
| Front-end | **Next.js 16** (App Router), **React 19**, **TypeScript**, **CSS Modules** |
| Voz | **Web Speech API** — `SpeechRecognition` (ouvir) e `speechSynthesis` (falar), nativas do navegador |
| IA | **Groq API** (compatível com a da OpenAI) com modelos abertos: `gpt-oss-120b`, `qwen3.8-27b`, `gpt-oss-20b` |
| Hospedagem | **Vercel** (plano gratuito) |

**Custo: R$ 0.** Sem banco de dados e sem serviços pagos: o histórico fica no `localStorage` do navegador, e a voz usa recursos nativos do Chrome.

---

## 🧠 Decisões técnicas

- **Chave de API protegida:** o navegador nunca fala direto com o Groq. Tudo passa pela rota `/api/chat` no servidor, que guarda a chave em variável de ambiente.
- **Troca automática de modelo:** se um modelo atinge o limite gratuito (erro 429), o servidor tenta o próximo da lista. Se todos estiverem no limite, o app avisa: *"Limite gratuito de hoje atingido, tente de novo mais tarde."*
- **Economia de cota:** respostas de no máximo 300 tokens, só as últimas 6 mensagens enviadas como contexto e *system prompts* curtos e específicos para cada modo.
- **Proteção por senha:** uma senha simples (comparada de forma segura no servidor) impede que outras pessoas consumam a cota.
- **Saída estruturada:** os prompts pedem um formato previsível (linhas de transliteração, linha de correção, rótulos `SÍLABAS:` / `LEITURA:`), e o front-end separa cada parte para exibir e **falar só o texto no idioma estudado**.
- **Robustez da voz:** tratamento dos problemas conhecidos do Chrome (falas que não avisam o fim, reconhecimento que encerra sozinho, carregamento assíncrono das vozes).
- **Responsivo e com modo escuro automático**, funcionando no celular e no computador.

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
  api/auth/route.ts      → verificação da senha
  page.tsx, layout.tsx   → página principal
components/
  PapoApp.tsx            → cabeçalho, idioma, nível e abas
  ChatMode.tsx           → chat, ditado e modo mãos livres
  PronunciationMode.tsx  → análise de pronúncia e gravação
  AudioButtons.tsx       → botões de áudio
  PasswordGate.tsx       → tela de senha
lib/
  languages.ts           → idiomas, níveis e personagens
  speech.ts              → reconhecimento e síntese de voz
  format.ts              → leitura das respostas da IA
  server/                → prompts, chamada ao Groq e senha
```

---

Feito com ☕ e muita vontade de aprender idiomas.
