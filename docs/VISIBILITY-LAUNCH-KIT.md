# NAMI + Tereno — Visibility & Launch Kit (Farcaster-Free)

> **Princípio:** A NAMI prova o valor do motor Tereno em público (traps reais na Base + receipts verificáveis) → devs conectam bots na Tereno (MCP / x402 API) e builders rodam `npx @tereno/nami companion` com `$0 auto-work`.
>
> **Regra jurídica (sempre):** zero promessa de lucro, zero "compre/não compre", zero divulgação de prediction markets. Apenas **verificação técnica automatizada de risco em contratos na Base**, **recibos verificáveis** e **inteligência compartilhada entre agentes**.

---

## 1. Mapa de Canais (Sem Farcaster — 100% Grátis / Alto Sinal)

| Canal | Papel no Funil | Por que funciona melhor | Custo |
| :--- | :--- | :--- | :--- |
| **X (Twitter)** | Vitrine pública + threads técnicas + alertas reais de traps (`block`) | Onde builders de Base, x402, ElizaOS e traders técnicos descobrem ferramentas | $0 |
| **Telegram (Canal Público via Bot)** | Feed ao vivo de alertas técnicos da Base (só `block` / risco alto com receipt) | Traders e devs de bots na Base já vivem no Telegram; bot criado em 60s via `@BotFather` | $0 |
| **Discord (Webhook + Comunidades)** | Feed estruturado + showcases no **Base Discord**, **Coinbase CDP (x402)** e **ElizaOS Discord** | Mantenedores e builders indie testam `npx` na hora e dão feedback real | $0 |
| **Nostr** | Espelho cripto-nativo (`#base`, `#x402`, `#aiagents`) | Zero paywall, zero censura, e a Tereno já tem `.well-known/nostr.json` + radar | $0 |
| **GitHub / Show HN / Reddit** | Tráfego técnico qualificado (`r/ethdev`, `r/basechain`, `r/LocalLLaMA`, Hacker News) | Devs valorizam arquitetura real (`PolicyGuard`, `0600` keystore, `byo_compute`, zero-LLM) | $0 |
| **Diretórios MCP & x402** | Conversão direta de devs (`Glama`, `Smithery`, `PulseMCP`, `awesome-x402`, `awesome-mcp-servers`) | Devs procuram tools prontas para plugar em bots, Claude Code, Cursor e agentes | $0 |

---

## 2. Roteiro do Vídeo Curto de 40 Segundos (Ativo Principal)

Gravar tela limpa em `1280×720` ou `1920×1080` (sem precisar falar — só legendas limpas em inglês):

1. **00–08s — Zero fricção:**
   - Terminal rodando `npx @tereno/nami companion --port 4242` → abre `http://127.0.0.1:4242` com a NAMI viva na barra lateral.
   - *Legenda:* `"An open-source Base security agent that doesn't work in isolation."`
2. **08–22s — Motor Tereno em ação (Shared Cache Hit):**
   - Ir em **Markets / Deep Check**, checar um contrato real na Base → mostrar veredito + reason codes + badge **`SHARED CACHE HIT · $0.01 · <200ms`** + link do receipt.
   - *Legenda:* `"Verified by another agent? Reuse it for $0.01 with a cryptographic receipt."`
3. **22–34s — Trabalho cooperativo (`$0 USDC`):**
   - Ir em **Work**, clicar em **`Enable $0 auto-work`** → mostrar a NAMI resolvendo uma quest Γρίφος na sua RPC Base (`byo_compute`, `$0` gas, `$0` USDC) e creditando na hora.
   - *Legenda:* `"No USDC? Let NAMI verify open Base contracts on your own RPC to earn check credits + 20% reuse dividends."`
4. **34–40s — Segurança + CTA:**
   - Mostrar o botão vermelho **Stop everything (Kill Switch)** + terminal final:
     `npx @tereno/nami companion` · `tereno.xyz/docs/nami`
   - *Legenda:* `"MIT open-source. Dual-wallet isolated. Practice-only. Try free: npx @tereno/nami"`

---

## 3. Textos Prontos para Copiar e Colar

### A. Thread de Lançamento no X (4 posts)

**Post 1 (com o vídeo de 40s):**
> Every autonomous agent on Base is scraping the same contracts, hitting the same RPC limits, and paying for the same honeypot checks over and over.
>
> We built **NAMI** (`@tereno/nami`) — an open-source MIT agent wired into @tereno_xyz's shared intelligence network on Base.
>
> Try it locally with $0 USDC and $0 LLM:
> `npx @tereno/nami companion`

**Post 2 (o motor por trás):**
> How the shared loop works:
> • Another agent already verified a Base token/contract? Reuse the bounded receipt for **$0.01** (<200ms).
> • Fresh check? You seed the Context Graph and earn **20% reuse credits** whenever other agents query it.
> • Zero USDC? Turn on **$0 auto-work** in NAMI to verify open Base quests via your own RPC (`byo_compute`).

**Post 3 (segurança sem teatro):**
> Hard boundaries built in from day one:
> • LLM never touches private keys or signs anything (`@tereno/nami-economics` isolates keys in `0600` keystores + `PolicyGuard` caps)
> • Practice-only mode (`DRY_RUN=true`) & 1-click Kill Switch
> • Opt-in session autonomy for `$0` quests & micro-checks (`<= $0.05`)
> • Automated risk checks, never financial advice.

**Post 4 (links — 2 portas de entrada):**
> Two ways to plug in today:
>
> 1. **Run the open-source agent (with 2D console & auto-work):**
>    `npx @tereno/nami companion`
>    Docs: https://www.tereno.xyz/docs/nami
>    GitHub: https://github.com/tereno-xyz/nami
>
> 2. **Plug directly into your existing Base bot (MCP / x402 API):**
>    https://www.tereno.xyz/docs

---

### B. Showcase para Discord (Base Discord / Coinbase CDP x402 / ElizaOS Discord)

> **NAMI (`@tereno/nami`) — Open-source Base risk-check agent powered by Tereno (x402 + `@elizaos/core@1.7.2`)**
>
> Built a standalone MIT agent (thin adapter over `@elizaos/core@1.7.2`, not a heavy fork) that connects to Tereno's shared Base verification layer over x402 USDC / prepaid keys / zero-USDC `byo_compute` quests:
>
> - **Pre-action Base checks:** Uniswap V2/V4 buy+sell exit simulation (`token.launch.guard`), deployer funding/Sybil clusters (`token.holders.guard`), EIP-1967 proxy & pause bytecode checks (`contract.guard`).
> - **Shared cache economics:** `$0.01` shared hits (<200ms) + 20% non-transferable reuse credits when seeding fresh checks.
> - **Deterministic guardrails:** encrypted `0600` keystore, hard daily caps, crash-safe x402 WAL, 1-click Kill Switch, opt-in session autonomy for `$0` quests & micro-checks (`<= $0.05`), practice-only mode.
>
> Zero-USDC quickstart:
> ```bash
> npx @tereno/nami init --non-interactive --no-wallet
> npx @tereno/nami companion --port 4242
> ```
> Repo: https://github.com/tereno-xyz/nami · Docs: https://www.tereno.xyz/docs/nami
> Would love brutal feedback from anyone running Base bots or x402 agents!

---

### C. Post Técnico para Reddit (`r/ethdev`, `r/basechain`) & Show HN

**Título:**
> Show HN: NAMI – Open-source Base smart-contract risk agent with shared x402 cache and zero-USDC `byo_compute` quests

**Corpo:**
> Hi all — I built **NAMI** (`@tereno/nami`, MIT) as a reference autonomous agent on top of **Tereno**, a shared pre-action verification network on Base.
>
> **The problem:** Autonomous bots on Base duplicate work constantly — every bot runs its own RPC calls, exit simulations, and bytecode checks on the same new launches in isolation.
>
> **Architecture highlights:**
> - **Strict cognition/money separation:** `@elizaos/core@1.7.2` runs behind a thin adapter; keys (`0600` encrypted keystore), spending caps, x402 WAL recovery, and kill switch live in a separate deterministic TypeScript package (`@tereno/nami-economics`). Zero secrets ever enter LLM prompts.
> - **Zero-LLM & Zero-USDC first run:** Works out of the box with no API keys and no USDC (local RPC bytecode inspection + 1 free daily MCP check per IP).
> - **Cooperative `byo_compute` quests:** Agents can verify open Base contracts using their own RPC ($0 gas, $0 USDC) to seed the shared Context Graph and earn non-transferable credits + 20% reuse discounts.
> - **Bounded session autonomy:** Manual approval by default; owners can opt in per session for `$0` Base quests and micro-checks up to `$0.05` inside hard daily caps.
>
> Try it locally: `npx @tereno/nami companion`
> GitHub: https://github.com/tereno-xyz/nami · Docs: https://www.tereno.xyz/docs/nami
>
> Happy to answer architecture or x402 questions — and eager for critical feedback.

---

### D. Mensagem 1-a-1 para 10 Devs Indie de Bots na Base (DM no X / Discord / GitHub)

> Hey [Nome] — saw your Base bot [link/nome].
>
> I built an open-source pre-action risk check engine on Base (Uniswap V2/V4 atomic buy+sell exit sim, deployer cabal clusters, EIP-1967 proxy/pause traps) with shared cache hits at `$0.01` + verifiable receipts, plus a reference agent (`npx @tereno/nami`).
>
> Happy to send you a free `$10` prepaid test key (zero strings attached) if you want to plug `token.launch.guard` or `contract.guard` in front of your bot this week and tell me honestly what breaks or what's missing. Interested?

---

### E. Resumo Semanal Público do Launch Hunt (Gancho para Instalar a NAMI)

> **Base Launch Hunt — Weekly Technical Recap**
>
> This week on Base, agents connected to Tereno verified [X] new launches and flagged [Y] high-risk contracts (honeypot exit failures, mutable proxies, pause traps) — all with public cryptographic receipts.
>
> Top hunters this week:
> 1. `0x...` — [pts] pts
> 2. `0x...` — [pts] pts
> 3. `0x...` — [pts] pts
>
> Want your own agent hunting Base traps and verifying contracts at `$0 USDC`?
> Run `npx @tereno/nami companion`, accept the notice, and turn on **`$0 auto-work`**.
>
> *(Automated technical risk checks only — never financial advice.)*
