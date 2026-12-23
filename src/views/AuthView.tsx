import { useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Loader2 } from 'lucide-react';
import { PrivacyInfoModal } from '../components/PrivacyInfoModal';
import { isCloudConfigured, supabase } from '../services/supabaseClient';

type AuthMode = 'login' | 'signup' | 'reset';

interface AuthViewProps {
  onContinueOffline?: () => void;
}

export function AuthView({ onContinueOffline }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Informe um e-mail válido.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setErrorMessage('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (!isCloudConfigured || !supabase) {
      setErrorMessage(
        'O servidor de contas ainda não está vinculado a este build. Você pode continuar no modo local.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMessage('E-mail ou senha inválidos. Verifique os dados e tente novamente.');
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMessage(
            error.message.toLowerCase().includes('already')
              ? 'Este e-mail já possui uma conta. Tente entrar ou recuperar sua senha.'
              : 'Não foi possível criar sua conta agora. Tente novamente.'
          );
        } else if (!data.session) {
          setSuccessMessage(
            'Conta criada! Enviamos um link de confirmação para o seu e-mail antes do primeiro acesso.'
          );
          setMode('login');
          setPassword('');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
        if (error) {
          setErrorMessage('Não foi possível enviar o e-mail de recuperação agora.');
        } else {
          setSuccessMessage(
            'Se este e-mail estiver cadastrado, enviaremos instruções para redefinir sua senha.'
          );
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-paper px-5 py-10 text-ink">
      <div className="mx-auto w-full max-w-sm space-y-7">
        <header className="space-y-2 border-b border-hairline pb-5">
          <p className="editorial-label">Diário alimentar inteligente</p>
          <h1 className="font-serif text-[38px] font-medium leading-none tracking-tight text-ink">
            FITOOD
          </h1>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {mode === 'login' && 'Entre para sincronizar seu diário, cardápio e assinatura.'}
            {mode === 'signup' && 'Crie sua conta gratuita para analisar refeições e salvar metas.'}
            {mode === 'reset' && 'Informe seu e-mail para receber o link de recuperação.'}
          </p>
        </header>

        <div
          role="tablist"
          aria-label="Modo de acesso"
          className="flex gap-5 border-b border-hairline"
        >
          {(
            [
              { id: 'login', label: 'Entrar' },
              { id: 'signup', label: 'Criar conta' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(tab.id);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`min-h-[40px] border-b-2 pb-2 text-sm transition-colors ${
                  active
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent font-medium text-ink-secondary hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div>
            <label htmlFor="auth-email" className="editorial-label mb-1.5 block">
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com.br"
              className="min-h-[46px] w-full rounded-[10px] border border-hairline bg-elevated px-3.5 text-sm text-ink placeholder:text-ink-secondary/70"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label htmlFor="auth-password" className="editorial-label mb-1.5 block">
                Senha
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                className="min-h-[46px] w-full rounded-[10px] border border-hairline bg-elevated px-3.5 text-sm text-ink placeholder:text-ink-secondary/70"
              />
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 border-l-2 border-danger bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 border-l-2 border-brand bg-brand-tint px-3.5 py-2.5 text-xs text-brand-ink"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{successMessage}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {mode === 'login' && 'Entrar no FITOOD'}
            {mode === 'signup' && 'Criar conta gratuita'}
            {mode === 'reset' && 'Enviar link de recuperação'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMessage(null);
              }}
              className="font-semibold text-brand-ink underline-offset-4 hover:underline"
            >
              Voltar para entrar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className="font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
            >
              Esqueci minha senha
            </button>
          )}

          {onContinueOffline && (
            <button
              type="button"
              onClick={onContinueOffline}
              className="font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
            >
              Usar offline
            </button>
          )}
        </div>

        <footer className="border-t border-hairline pt-4">
          <button
            type="button"
            onClick={() => setIsPrivacyOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-ink-secondary underline-offset-4 hover:text-ink hover:underline"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Privacidade, Termos e Transparência de IA
          </button>
        </footer>
      </div>

      <PrivacyInfoModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />
    </div>
  );
}
