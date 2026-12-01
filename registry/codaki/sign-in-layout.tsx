// Developed by Codaki - https://codaki.com

import type { ReactNode } from 'react';
import { PoweredByCodaki, type PoweredByCodakiTone } from '@/components/codaki/powered-by-codaki';

export interface SignInLayoutProps {
  /** The client's logo or brand mark, shown on the brand panel. */
  readonly brand: ReactNode;
  readonly title: string;
  readonly description?: ReactNode;
  /** Optional icon above the heading (an access-pending screen, for one). */
  readonly icon?: ReactNode;
  /** Background classes of the brand panel: the client's own brand colour. */
  readonly brandPanelClassName?: string;
  /** Signature tone for the form column; `ink` fits the light `bg-card` default. */
  readonly signatureTone?: PoweredByCodakiTone;
  readonly children?: ReactNode;
}

/**
 * Codaki's sign-in frame, shared by every system Codaki builds: the client's brand panel next to the form
 * column, and the Powered by Codaki signature at the foot of the form column. DOM order is brand panel, then
 * form column, so at `lg` the panel sits at inline-start (the right edge in RTL) and below `lg` it becomes a
 * band above the form. Only the panel carries the client's colour; the form column uses the token contract.
 */
export function SignInLayout({
  brand,
  title,
  description,
  icon,
  brandPanelClassName = 'bg-primary text-primary-foreground',
  signatureTone = 'ink',
  children,
}: SignInLayoutProps) {
  return (
    <div className="flex min-h-svh flex-1 flex-col lg:flex-row">
      <div className={`flex items-center justify-center p-8 lg:w-1/2 ${brandPanelClassName}`}>{brand}</div>
      <main className="flex flex-1 flex-col items-center bg-card px-4 pt-8 pb-4 lg:px-6 lg:pt-12">
        <div className="flex w-full max-w-sm flex-1 flex-col lg:justify-center">
          <div className="flex flex-col items-center gap-2 text-center">
            {icon}
            <h1 className="text-2xl font-semibold">{title}</h1>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          <div className="mt-8">{children}</div>
        </div>
        <footer className="pt-8">
          <PoweredByCodaki tone={signatureTone} />
        </footer>
      </main>
    </div>
  );
}
