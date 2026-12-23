import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface PrivacyInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PrivacyInfoModal({ isOpen, onClose }: PrivacyInfoModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const timer = setTimeout(() => closeButtonRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1A211C]/55 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-privacidade-modal"
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[16px] border border-hairline bg-elevated sm:rounded-[14px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <h2 id="titulo-privacidade-modal" className="font-serif text-xl font-medium text-ink">
            Privacidade, Termos e IA
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de privacidade"
            className="flex h-10 w-10 items-center justify-center rounded-[10px] text-ink-secondary hover:bg-well hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-sm leading-relaxed text-ink">
          <div
            role="note"
            className="border-l-2 border-[#B98B3E] bg-warn-bg px-3.5 py-2.5 text-xs text-warn-text"
          >
            <strong>Minuta técnica (pendente de revisão jurídica):</strong> antes de publicar
            comercialmente ou em loja de aplicativos, o responsável deve preencher razão social/CNPJ,
            e-mail do controlador/encarregado (DPO) e validar as bases legais (LGPD).
          </div>

          <section className="space-y-1.5">
            <h3 className="editorial-label">1. Dados coletados e armazenamento</h3>
            <p className="text-[13px] text-ink-secondary">
              O FITOOD não utiliza cookies de publicidade, não vende dados e não exibe anúncios.
              Refeições, hidratação, perfil corporal (peso, altura, idade, sexo biológico, atividade
              e objetivo), metas e — de forma opcional — preferências alimentares, alergias,
              intolerâncias e condições de saúde ficam salvos no dispositivo (
              <code className="font-mono text-xs">Preferences</code> no Android /{' '}
              <code className="font-mono text-xs">localStorage</code> na Web) e, quando você cria
              uma conta, sincronizados com segurança em banco PostgreSQL (Supabase) protegido por
              políticas de isolamento por usuário (Row Level Security). Dados de saúde são tratados
              como dados sensíveis (LGPD Art. 5º, II e Art. 11), exclusivamente para personalizar
              seu cardápio e exibir precauções educativas. O backup automático do Android está
              desativado (<code className="font-mono text-xs">allowBackup=false</code>).
            </p>
          </section>

          <section className="space-y-1.5 border-t border-hairline pt-4">
            <h3 className="editorial-label">2. Fotos, Inteligência Artificial e assinaturas</h3>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-ink-secondary">
              <li>
                <strong className="text-ink">Análise por IA no servidor:</strong> quando o serviço
                em nuvem está ativo, a imagem é comprimida no aparelho (sem metadados EXIF) e
                enviada ao servidor FITOOD para análise via Google Gemini 2.5 Flash. Nenhuma chave
                secreta fica exposta no aplicativo. Esse processamento pode envolver transferência
                internacional de dados (LGPD Art. 33).
              </li>
              <li>
                <strong className="text-ink">Modo local offline:</strong> antes da vinculação ao
                servidor ou sem conexão, nenhuma foto sai do dispositivo.
              </li>
              <li>
                <strong className="text-ink">Assinaturas Google Play:</strong> cobrança, renovação
                e cancelamento são processados exclusivamente pela Google Play Store (integração
                RevenueCat). O FITOOD não armazena dados de cartão de crédito.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5 border-t border-hairline pt-4">
            <h3 className="editorial-label">3. Revisão humana, precauções e limites educativos</h3>
            <p className="text-[13px] text-ink-secondary">
              Nenhuma estimativa é salva automaticamente sem confirmação: você sempre pode editar
              gramas, adicionar ou remover alimentos. Os valores, cardápios e{' '}
              <strong className="text-ink">precauções de saúde</strong> exibidos têm finalidade
              exclusivamente educativa (base inspirada na Tabela TACO) e não substituem avaliação
              médica, diagnóstico ou acompanhamento com nutricionista (CRN).
            </p>
          </section>

          <section className="space-y-1.5 border-t border-hairline pt-4">
            <h3 className="editorial-label">4. Seus direitos (LGPD Art. 18)</h3>
            <p className="text-[13px] text-ink-secondary">
              Você pode consultar, corrigir, exportar seus registros em JSON (portabilidade) e
              solicitar a <strong>exclusão definitiva da sua conta e dados</strong> diretamente na
              tela de <strong>Ajustes</strong>.
            </p>
          </section>
        </div>

        <div className="border-t border-hairline px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] w-full rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
