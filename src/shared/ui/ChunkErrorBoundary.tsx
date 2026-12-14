import { Component, type ReactNode } from 'react';

// Catches a failed lazy chunk load (for example a tab left open across a deploy: the old hashed
// file no longer exists). Without a boundary React would unmount the whole app (blank page).
// Only the lazy admin area sits inside it, so the public site keeps working.
export default class ChunkErrorBoundary extends Component<
  { message: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <p className="warn">{this.props.message}</p>;
    return this.props.children;
  }
}
