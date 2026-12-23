import { IMC_TABLE, calculateImc, formatPtBrNumber, type ImcTone } from '../utils/nutrition';

interface ImcCardProps {
  pesoKg: number;
  alturaCm: number;
  idade: number;
}

const TONE_TEXT_CLASS: Record<ImcTone, string> = {
  info: 'text-water',
  healthy: 'text-brand-ink',
  warn: 'text-macro-carb',
  danger: 'text-danger',
};

const TONE_BORDER_CLASS: Record<ImcTone, string> = {
  info: 'border-water bg-well',
  healthy: 'border-brand bg-brand-tint',
  warn: 'border-macro-carb-bar bg-warn-bg',
  danger: 'border-danger bg-danger-soft',
};

export function ImcCard({ pesoKg, alturaCm, idade }: ImcCardProps) {
  const result = calculateImc(pesoKg, alturaCm, idade);

  return (
    <section
      aria-labelledby="titulo-imc"
      className="space-y-4 border-t border-hairline pt-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 id="titulo-imc" className="editorial-label">
            Índice de Massa Corporal (IMC)
          </h3>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
            <span className="font-serif text-[36px] font-medium leading-none tracking-tight text-ink tabular-nums">
              {formatPtBrNumber(result.imc, 1)}
            </span>
            <span className={`text-sm font-semibold ${TONE_TEXT_CLASS[result.tone]}`}>
              {result.label}
            </span>
          </div>
        </div>
        <div className="text-left font-mono text-[11px] text-ink-secondary tabular-nums sm:text-right">
          <p>Ref. {Math.round(alturaCm)} cm</p>
          <p className="mt-0.5 text-ink">
            {formatPtBrNumber(result.pesoMinSaudavelKg, 1)} kg –{' '}
            {formatPtBrNumber(result.pesoMaxSaudavelKg, 1)} kg
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <div
          className="relative flex h-2.5 w-full overflow-hidden rounded-full"
          role="img"
          aria-label={`IMC ${formatPtBrNumber(result.imc, 1)} — ${result.label}`}
        >
          <div className="h-full bg-[#4A8094]" style={{ width: '13%' }} />
          <div className="h-full bg-brand" style={{ width: '24%' }} />
          <div className="h-full bg-macro-carb-bar" style={{ width: '18.5%' }} />
          <div className="h-full bg-[#C45147]" style={{ width: '44.5%' }} />
          <div
            aria-hidden="true"
            className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-paper"
            style={{ left: `${result.markerPercent}%` }}
          />
        </div>
        <div className="flex justify-between font-mono text-[10px] text-ink-secondary tabular-nums">
          <span>15</span>
          <span>18,5</span>
          <span>25</span>
          <span>30</span>
          <span>40+</span>
        </div>
      </div>

      <div className="space-y-1">
        <p className="editorial-label pb-1">Tabela de referência (OMS)</p>
        <div className="overflow-hidden border-y border-hairline">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-hairline font-mono text-[10px] uppercase tracking-[0.06em] text-ink-secondary">
                <th scope="col" className="py-2 pr-2 font-medium">
                  Faixa IMC
                </th>
                <th scope="col" className="py-2 pr-2 font-medium">
                  Classificação
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {IMC_TABLE.map((band) => {
                const isCurrent = band.id === result.category;
                return (
                  <tr
                    key={band.id}
                    className={
                      isCurrent ? `border-l-2 ${TONE_BORDER_CLASS[band.tone]}` : ''
                    }
                  >
                    <td
                      className={`py-2 pr-2 font-mono tabular-nums ${
                        isCurrent ? 'pl-2 font-semibold text-ink' : 'text-ink-secondary'
                      }`}
                    >
                      {band.rangeLabel}
                    </td>
                    <td
                      className={`py-2 pr-2 ${
                        isCurrent ? 'font-semibold text-ink' : 'text-ink-secondary'
                      }`}
                    >
                      {band.label}
                    </td>
                    <td className="py-2 pr-2 text-right font-mono text-[10px] uppercase tracking-[0.05em]">
                      {isCurrent ? (
                        <span className={`font-semibold ${TONE_TEXT_CLASS[band.tone]}`}>
                          Atual
                        </span>
                      ) : (
                        <span className="text-ink-secondary/40">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-ink-secondary">
        O IMC é uma referência inicial de triagem: ele não diferencia massa muscular de gordura
        corporal.
        {result.ageNote ? ` ${result.ageNote}` : ''}
      </p>
    </section>
  );
}
