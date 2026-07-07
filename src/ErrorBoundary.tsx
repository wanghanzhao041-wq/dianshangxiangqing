import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = {
  children: ReactNode
}

type State = {
  error: Error | null
}

class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info)
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <main className="fallback-page">
        <h1>页面出现错误</h1>
        <p>请刷新页面重试。如果刚刚上传了图片，可以换一张较小的图片再试。</p>
        <pre>{this.state.error.message}</pre>
      </main>
    )
  }
}

export default ErrorBoundary
