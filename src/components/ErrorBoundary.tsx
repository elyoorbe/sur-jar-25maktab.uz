import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Kutilmagan xatolik yuz berdi',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)]">
          <div className="max-w-lg w-full p-8 rounded-3xl bg-[var(--surface)] border border-[var(--line)] shadow-xl text-center">
            <h2 className="text-2xl font-bold mb-3">Tizimda xatolik yuz berdi</h2>
            <p className="text-sm text-[var(--muted)] mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              className="btn"
              onClick={() => window.location.reload()}
            >
              Sahifani yangilash
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
