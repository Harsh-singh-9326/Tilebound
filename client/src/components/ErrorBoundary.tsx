import React from 'react';
import { PixelShield } from './PixelSprites';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected kingdom anomaly.' };
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            background: '#121015',
          }}
        >
          <div className="rpg-panel-burgundy" style={{ maxWidth: 480, padding: 24, textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
              <PixelShield size={40} />
            </div>
            <div className="pixel-label" style={{ marginBottom: 6 }}>
              ROYAL CHAMBER DISRUPTED
            </div>
            <h1 className="font-serif" style={{ fontSize: 26, color: 'var(--rp-gold-bright)', marginBottom: 10 }}>
              Something Went Awry
            </h1>
            <p style={{ color: 'var(--rp-parchment)', marginBottom: 16 }}>
              Your local progress in IndexedDB remains safely preserved. Reload the realm to continue your quest.
            </p>
            <div
              className="font-pixel"
              style={{ fontSize: 10, color: '#f0b2a8', marginBottom: 18, wordBreak: 'break-word' }}
            >
              {this.state.message}
            </div>
            <button
              type="button"
              className="pixel-btn pixel-btn-gold"
              onClick={() => window.location.reload()}
            >
              Reload Royal Puzzle
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
