import { Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

class Crash extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null }

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : '界面出错了' }
  }

  render() {
    if (!this.state.message) return this.props.children
    return (
      <div className="crash">
        <h1>优雅草 Lito 遇到问题</h1>
        <p>{this.state.message}</p>
        <button type="button" className="primary" onClick={() => location.reload()}>
          重新打开
        </button>
      </div>
    )
  }
}

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <Crash>
      <App />
    </Crash>,
  )
}
