/*
 * Copyright (c) 2026 成都市一颗优雅草科技有限公司
 * 官方网站: www.youyacao.com
 *
 * 作者: 成都市一颗优雅草科技有限公司
 * 本项目参与组员: 卓伊凡
 * 卓伊凡抖音号：zhuoivan
 * 联系邮箱: 422108995@qq.com
 * 所属企业: 成都市一颗优雅草科技有限公司
 * 优雅草开源QQ交流群：929353806
 */

import type { ReactNode } from 'react'
import logo from '../img/youyacao-logo.png'
import { KIND_META } from '../lib/kind'
import type { RecentItem } from '../lib/recent'
import { BrandBar } from './BrandBar'
import { IconDoc, IconSheet, IconSlide } from './icons'

export function Home({
  dragging,
  recents,
  canRemember,
  onOpenWord,
  onOpenSheet,
  onOpenSlide,
  onNewWord,
  onNewSheet,
  onNewSlide,
  onOpenRecent,
  onForget,
  onSettings,
}: {
  dragging: boolean
  recents: RecentItem[]
  canRemember: boolean
  onOpenWord: () => void
  onOpenSheet: () => void
  onOpenSlide: () => void
  onNewWord: () => void
  onNewSheet: () => void
  onNewSlide: () => void
  onOpenRecent: (item: RecentItem) => void
  onForget: (id: string) => void
  onSettings: () => void
}) {
  return (
    <div className={dragging ? 'home dragging' : 'home'}>
      <header className="brand">
        <img className="brand-logo" src={logo} alt="一颗优雅草 YI KE YOU YA CAO" />
        <div>
          <h1>优雅草 Lito</h1>
          <p className="brand-co">成都市一颗优雅草科技有限公司</p>
        </div>
      </header>
      <section className="intro">
        <p>
          优雅草 Lito 非常轻量，而且免费。做它是为了方便我们优雅草团队自己的同事，也方便其他人：在这台电脑上打开和编辑
          Word、Excel、PPT。没有云，没有账号，文件不会上传。
        </p>
      </section>
      <main className="home-main">
        <section className="kind-grid" aria-label="新建或打开">
          <KindCard
            icon={<IconDoc />}
            title="Word"
            detail=".doc、.docx"
            onNew={onNewWord}
            onOpen={onOpenWord}
          />
          <KindCard
            icon={<IconSheet />}
            title="Excel"
            detail=".xlsx、.xls、.csv"
            onNew={onNewSheet}
            onOpen={onOpenSheet}
          />
          <KindCard
            icon={<IconSlide />}
            title="PPT"
            detail=".pptx、.ppt"
            onNew={onNewSlide}
            onOpen={onOpenSlide}
          />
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
          <p>
            <button type="button" className="ghost" onClick={onSettings}>
              设置
            </button>
          </p>
          <p>三种格式都可以新建空白，或浏览本机打开已有文件。不联网，不上传。v1.0.6</p>
          <p>
            官网{' '}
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
      <BrandBar />
    </div>
  )
}

function KindCard({
  icon,
  title,
  detail,
  onNew,
  onOpen,
}: {
  icon: ReactNode
  title: string
  detail: string
  onNew: () => void
  onOpen: () => void
}) {
  return (
    <article className="kind-card">
      {icon}
      <div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
      <div className="kind-actions">
        <button type="button" className="primary" onClick={onNew}>
          新建空白
        </button>
        <button type="button" className="ghost" onClick={onOpen}>
          打开已有
        </button>
      </div>
    </article>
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
