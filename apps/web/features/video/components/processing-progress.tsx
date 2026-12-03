import type { ProcessingStep } from '../types';

export function ProcessingProgress({
  currentStep,
  progress,
}: {
  currentStep: ProcessingStep;
  progress: string;
  error?: string;
}) {
  const steps = [
    { step: 'uploading', title: 'Preparar el material' },
    { step: 'transcribing', title: 'Transcribir el audio' },
    { step: 'analyzing', title: 'Analizar los fragmentos' },
  ];
  const index = steps.findIndex(({ step }) => step === currentStep);
  if (index === -1) return null;
  return (
    <div className="production-stack" aria-live="polite">
      <ol className="production-steps">
        {steps.map(({ step, title }, i) => (
          <li key={step} aria-current={i === index ? 'step' : undefined} data-complete={i < index}>
            <span>{i + 1}</span>
            {title}
          </li>
        ))}
      </ol>
      <p className="production-note">{progress}</p>
    </div>
  );
}
