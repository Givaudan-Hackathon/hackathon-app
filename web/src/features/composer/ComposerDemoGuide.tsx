import { useEffect, useRef } from 'react';
import { ArrowRight, Info } from 'lucide-react';

export function ComposerDemoGuide({
  choices,
  onClose,
}: {
  choices?: readonly string[];
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) {
      node.showModal();
      heading.current?.focus({ preventScroll: true });
      node.scrollTop = 0;
    }
  }, []);

  return (
    <dialog
      ref={dialog}
      className="composer-demo-guide"
      aria-labelledby="composer-demo-title"
      onClose={onClose}
    >
      <div className="composer-demo-guide-content">
        <p className="composer-demo-guide-eyebrow">
          <Info size={19} aria-hidden="true" /> Version de test
        </p>
        <h2 ref={heading} id="composer-demo-title" tabIndex={-1}>
          Bienvenue dans notre version de démonstration
        </h2>
        <p>
          Vous utilisez une version de test dans laquelle l’intelligence
          artificielle n’est pas connectée en temps réel. Les recommandations
          sont issues de réponses précalculées enregistrées dans notre base de
          données.
        </p>
        {choices?.length ? (
          <>
            <strong>Pour découvrir le parcours complet, choisissez :</strong>
            <ol>
              {choices.map((choice) => (
                <li key={choice}>{choice}</li>
              ))}
            </ol>
          </>
        ) : null}
        <p>
          D’autres compositions sont possibles, mais certaines ne sont pas
          encore couvertes.
        </p>
        <button
          type="button"
          className="composer-primary"
          onClick={() => dialog.current?.close()}
        >
          Commencer la démonstration <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}
