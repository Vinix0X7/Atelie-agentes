# Plataforma de Agentes Personalizados

Personagens/agentes de chat personalizados unindo **agentes de IA, carros autônomos, robótica e personalização de personagem**. Cada personagem tem cara, efeitos, história, personalidade, escopo e regras de segurança — e o chat é o centro da experiência.

Versão independente, pronta para GitHub: **Node.js sem nenhuma dependência externa** (só a biblioteca padrão), interface em HTML/CSS/JS puro e persistência em arquivo JSON local.

## O que já funciona

- Tela de login/cadastro local (senha com hash scrypt, sessão por cookie HttpOnly)
- Categorias e busca interativa por nome, categoria e características (ex.: “robô fofo”, “anime energia”), atalho `/`
- Modelos originais (Kai, Vega, Bento, Íris, Lume) — sem copiar personagens protegidos por direitos autorais
- Criar, editar, duplicar, pausar e excluir personagens
- Foto própria enviada pelo usuário ou retrato original, efeitos configuráveis (aura, energia flamejante, partículas, órbitas, faíscas, neon) e botão de reduzir efeitos
- Conversa **salva** (histórico persiste) ou **temporária** (nada é gravado; some ao trocar de personagem ou fechar)
- Acessibilidade: foco de teclado visível, contraste, alvos de toque grandes, respeito a movimento reduzido, layout de celular e computador
- IA com provedor principal + provedor de reserva + **fallback local** que sempre responde no personagem

## Rodar localmente

Requer Node.js 20 ou mais novo. Não precisa instalar nada:

```bash
npm start
# abra http://localhost:3000
```

Testes automatizados:

```bash
npm test
```

## Variáveis de ambiente

Copie `.env.example` e ajuste. **Nunca commite chaves reais** — elas ficam só no servidor, nunca no navegador.

| Variável | Para quê |
|---|---|
| `PORT` | Porta do servidor (padrão 3000) |
| `DATA_FILE` | Caminho do banco JSON (padrão `./data/db.json`) |
| `COOKIE_SECURE` | `true` quando estiver atrás de HTTPS |
| `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` | Provedor de IA principal, API compatível com OpenAI (`/chat/completions`) |
| `AI_BACKUP_API_KEY` / `AI_BACKUP_BASE_URL` / `AI_BACKUP_MODEL` | Provedor de reserva, usado se o principal falhar ou a cota acabar |

Sem nenhuma chave, o chat responde pelo fallback local determinístico, usando história, personalidade, escopo e conhecimento do personagem. Com chave, a resposta vem do modelo; se ele parar, o reserva entra; se os dois falharem, o fallback garante resposta.

> Chaves gratuitas de provedores têm limites e condições que mudam; trate-as como ambiente de teste, não como garantia de produção.

## Subir para o GitHub

```bash
git init
git add .
git commit -m "Plataforma de Agentes Personalizados: primeira versão"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/plataforma-agentes-personalizados.git
git push -u origin main
```

Depois, o fluxo é o de sempre: mexer, testar (`npm test`), commitar e dar push. O workflow `.github/workflows/ci.yml` roda os testes automaticamente a cada push e pull request, no plano gratuito do GitHub Actions para repositórios públicos.

## Deploy gratuito (esteira)

O arquivo `render.yaml` já descreve o serviço no plano **free** do Render:

1. No Render, escolha **New → Blueprint** e conecte este repositório.
2. Preencha as variáveis `AI_*` no painel (elas não vão para o Git).
3. Cada push na `main` publica uma nova versão automaticamente.

Alternativas gratuitas semelhantes: Railway, Fly.io, Koyeb — o `Dockerfile` incluso ajuda em qualquer uma delas. **Nenhum plano gratuito é garantido para sempre**: limites, sono do serviço e condições mudam; confira as regras atuais do provedor antes de depender dele.

### Limitação importante de persistência

O banco é um arquivo JSON local. Em hospedagem gratuita o disco costuma ser **efêmero**: reinícios e novos deploys podem apagar contas, personagens e conversas salvas. Serve para testar e demonstrar. Para uso sério, o próximo passo é trocar `DATA_FILE` por um banco hospedado (ex.: Postgres/Supabase/Neon nos planos gratuitos) — a camada de dados está isolada em `src/server.js` para facilitar essa troca.

## Estrutura

```
public/          interface (index.html, styles.css, app.js)
src/server.js    servidor HTTP, API JSON, autenticação, adaptador de IA e fallback
test/            testes automatizados (node:test)
.github/         esteira de CI
render.yaml      deploy gratuito (blueprint)
Dockerfile       imagem opcional
data/            banco JSON local (não vai para o Git)
```

## Próximos passos

- **Xcode/iOS:** criar um app Swift/SwiftUI que consome esta mesma API (`/api/...`); o servidor continua sendo a fonte de verdade de login, personagens e conversas.
- **Banco hospedado** para persistência de verdade em produção.
- **Modelos mais interativos:** escolha de modelo por personagem, temperatura e custo exibidos na interface.
- Login social e recuperação de senha, quando sair do protótipo.

## Segurança e privacidade

- Senhas nunca são guardadas em texto puro (hash scrypt com salt).
- Chaves de API só existem no servidor.
- Conversa temporária não é gravada no banco.
- Cenários de carros autônomos e robótica são sempre **simulação**; nenhum veículo ou robô real é comandado.
