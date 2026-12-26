import { Component, type ReactNode } from "react";

/** Catches failures to read the database, as well as faults in the app itself. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main role="alert" className="mx-auto max-w-md space-y-4 p-6 pt-16">
        <h1 className="text-2xl font-semibold">Page Days can’t open your books</h1>
        <p>
          Something went wrong while reading the database on this device. Nothing has been deleted.
          Reload to try again. If you’re in a private window, open Page Days in a normal one.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Reload
        </button>
        <p className="text-sm text-muted">Details: {error.message || error.name}</p>
      </main>
    );
  }
}
