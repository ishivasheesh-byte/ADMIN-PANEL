import React from 'react'
import Icon from './Icon'

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    if (this.props.onReset) {
      this.props.onReset()
    } else {
      window.location.reload()
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[300px] flex items-center justify-center p-6 bg-surface">
          <div className="max-w-md w-full p-6 rounded-2xl bg-surface-container-low border border-outline-variant shadow-soft text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-red-500/10 text-red-600 flex items-center justify-center">
              <Icon name="error_outline" size={28} />
            </div>
            <div>
              <h3 className="text-base font-bold text-on-surface">Something went wrong</h3>
              <p className="text-xs text-secondary mt-1 leading-relaxed">
                An unexpected interface error occurred. You can reload the view or return to the dashboard.
              </p>
              {this.state.error?.message && (
                <div className="mt-3 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-left">
                  <p className="text-[11px] font-mono text-red-600 dark:text-red-400 break-words">
                    {this.state.error.message}
                  </p>
                </div>
              )}
            </div>
            <div className="flex justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/'
                }}
                className="app-button app-button-secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Go to Dashboard
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="app-button app-button-primary px-4 py-2 text-xs font-bold rounded-xl shadow-soft"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
