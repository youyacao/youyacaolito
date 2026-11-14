import { KIND_META } from '../lib/kind'
import type { RecentItem } from '../lib/recent'
import { IconDoc, IconSheet, IconSlide, Leaf } from './icons'

export function Home({
  dragging,
  recents,
  canRemember,
  onOpen,
  onNewWord,
  onNewSheet,
  onNewSlide,
  onOpenRecent,
  onForget,
}: {
  dragging: boolean
  recents: RecentItem[]
  canRemember: boolean
  onOpen: () => void
  onNewWord: () => void
  onNewSheet: () => void
  onNewSlide: () => void
  onOpenRecent: (item: RecentItem) => void
  onForget: (id: string) => void
}) {
  return (
    <div className={dragging ? 'home dragging' : 'home'}>
      <header className="hero">
        <div className="hero-inner">
          <div className="brand-lockup">
            <Leaf size={42} />
            <div>
              <div className="eyebrow">优雅草科技</div>
              <h1>优雅草 Lito</h1>
            </div>
          </div>
          <p className="lede">纯本地 · 无广告 · 打开即用</p>
          <p className="desc">打开和编辑 Word、PPT、Excel。没有云，没有账号，文件只留在这台电脑上。</p>
          <div className="hero-actions">
            <button type="button" className="primary xl" onClick={onOpen}>
              打开文件
            </button>
            <span className="or">或把文件拖进窗口 · Ctrl+O</span>
          </div>
        </div>
      </header>
      <main className="home-main">
        <section className="new-grid" aria-label="新建">
          <button type="button" className="new-card" onClick={onNewWord}>
            <IconDoc />
            <span>
              <strong>新建文字</strong>
              <small>标题、段落、加粗和列表</small>
            </span>
          </button>
          <button type="button" className="new-card" onClick={onNewSheet}>
            <IconSheet />
            <span>
              <strong>新建表格</strong>
              <small>单元格、多表和基础公式</small>
            </span>
          </button>
          <button type="button" className="new-card" onClick={onNewSlide}>
            <IconSlide />
            <span>
              <strong>新建演示</strong>
              <small>按页面改文字，版式留着</small>
            </span>
          </button>
        </section>
        {canRemember && (
          <section className="recent">
            <h2>最近打开</h2>
            {recents.length === 0 ? (
              <p className="quiet">打开过的文件会记在这台电脑上，方便下次继续。这里只记住位置，不复制文件。</p>
            ) : (
              <ul className="recent-list">
                {recents.map((item) => (
                  <li key={item.id}>
                    <button type="button" className="recent-item" onClick={() => onOpenRecent(item)}>
                      <b>{KIND_META[item.kind].label}</b>
                      <span>{item.name}</span>
                      <small>{formatTime(item.openedAt)}</small>
                    </button>
                    <button type="button" className="textish" onClick={() => onForget(item.id)}>
                      移除
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <footer>
          <p>支持 .doc、.docx、.xlsx、.xls、.csv、.pptx 的基础编辑。不联网，不上传。</p>
          <p>
            成都市一颗优雅草科技有限公司 · 官网{' '}
            <a href="https://www.youyacao.com" target="_blank" rel="noreferrer">
              www.youyacao.com
            </a>
            {' '}· 优雅草软件大全{' '}
            <a href="https://www.youyacao.cn" target="_blank" rel="noreferrer">
              www.youyacao.cn
            </a>
          </p>
        </footer>
      </main>
    </div>
  )
}

function formatTime(ts: number): string {
  const minutes = Math.round((Date.now() - ts) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} 天前`
  return new Date(ts).toLocaleDateString('zh-CN')
}
