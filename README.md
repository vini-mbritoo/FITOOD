# FITOOD

Aplicativo mobile-first (Web + Android via Capacitor) para registro alimentar por foto, leitura de tabela nutricional, cálculo de metas diárias (Mifflin-St Jeor e IMC), controle de hidratação e geração de cardápio completo personalizado com 6 refeições e 4 opções em cada horário (com medidas caseiras).

## Stack

- **Front-end:** React 19, Vite 6, TypeScript, Tailwind CSS, `lucide-react`
- **Mobile:** Capacitor 7 (`@capacitor/android`, `@capacitor/camera`, `@capacitor/preferences`, `@revenuecat/purchases-capacitor`)
- **Backend / IA:** Supabase (PostgreSQL com RLS + Edge Functions em Deno + Google Gemini)
- **Testes:** Vitest + Testing Library

## Desenvolvimento Web

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run test
npm run build
```

No Windows PowerShell, se `npm.ps1` estiver bloqueado, use `npm.cmd` e `npx.cmd`.

## Variáveis de Ambiente

Copie `.env.example` para `.env.local` e preencha com as chaves públicas do projeto Supabase:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_REVENUECAT_ANDROID_KEY=
```

Os segredos do servidor (`GEMINI_API_KEY`, `REVENUECAT_WEBHOOK_AUTH_TOKEN`, `ALLOWED_ORIGIN`) devem ser configurados exclusivamente no Supabase via `npx supabase secrets set`.

## Build Android (APK)

```bash
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

Para gerar versão `release` assinada, defina `NUTRIVISION_KEYSTORE_PATH`, `NUTRIVISION_KEYSTORE_PASSWORD`, `NUTRIVISION_KEY_ALIAS` e `NUTRIVISION_KEY_PASSWORD` no ambiente e rode `./gradlew assembleRelease`.

Também há workflow pronto para build em nuvem em `.github/workflows/android-apk.yml`.
