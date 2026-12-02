'use client'
import { useState } from 'react'
import { CHAPTERS, FINALE_CHAPTER } from '@/lib/chapters'
import { fireworkBus } from '@/lib/bus'
import { presentDropBus, santaWorld } from '@/lib/bus'
import { audio } from '@/lib/audio'
import { TREE_MODES, useStore } from '@/lib/store'
import Countdown from './Countdown'
import { Compass, LinkIcon, Replay, Skip, SoundOff, SoundOn, Sparkle } from './Icons'

/** Lớp giao diện điện ảnh: letterbox, phụ đề chương, thanh tiến trình, điều khiển */
export default function Overlay() {
  const phase = useStore((s) => s.phase)
  const chapter = useStore((s) => s.chapter)
  const soundOn = useStore((s) => s.soundOn)
  const recipient = useStore((s) => s.recipient)
  const { next, replay, explore, goTo, setSound } = useStore.getState()
  const ch = CHAPTERS[chapter]
  const story = phase === 'story'
  const isFinale = story && chapter === FINALE_CHAPTER

  if (phase === 'intro') return null

  return (
    <div className={`overlay ${story ? 'is-story' : 'is-explore'}`}>
      <div className="letterbox top" />
      <div className="letterbox bottom" />

      {story && (
        <nav className="chapters" aria-label="Các chương">
          {CHAPTERS.map((c, i) => (
            <button
              key={c.id}
              className={`chapter-dot ${i === chapter ? 'active' : ''} ${i < chapter ? 'done' : ''}`}
              onClick={() => goTo(i)}
              title={c.title}
              aria-label={`${c.kicker}: ${c.title}`}
            >
              <span style={i === chapter ? { animationDuration: `${c.duration}s` } : undefined} />
            </button>
          ))}
        </nav>
      )}

      {story && !isFinale && (
        <div className="caption" key={ch.id}>
          <p className="caption-kicker">{ch.kicker}</p>
          <h2 className="caption-title">{ch.title}</h2>
          <p className="caption-sub">{ch.subtitle}</p>
        </div>
      )}

      {isFinale && (
        <div className="finale" key="finale">
          {recipient && <p className="finale-to">Gửi {recipient} thân yêu</p>}
          <p className="finale-sub">{ch.subtitle}</p>
        </div>
      )}

      {phase === 'explore' && <ExplorePanel />}

      <div className="controls">
        <button className="icon-btn" onClick={() => setSound(!soundOn)} aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'} title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}>
          {soundOn ? <SoundOn /> : <SoundOff />}
        </button>
        {story && (
          <button className="icon-btn" onClick={next} aria-label="Chương tiếp theo" title="Chương tiếp theo">
            <Skip />
          </button>
        )}
        <button className="icon-btn" onClick={replay} aria-label="Xem lại từ đầu" title="Xem lại từ đầu">
          <Replay />
        </button>
        {story && (
          <button className="pill-btn" onClick={explore}>
            <Compass /> Tự khám phá
          </button>
        )}
      </div>
    </div>
  )
}

function ExplorePanel() {
  const treeMode = useStore((s) => s.treeMode)
  const [name, setName] = useState('')
  const [copied, setCopied] = useState(false)

  const share = async () => {
    const url = new URL(window.location.href)
    url.search = name.trim() ? `?to=${encodeURIComponent(name.trim().slice(0, 40))}` : ''
    try {
      await navigator.clipboard.writeText(url.toString())
      setCopied(true)
      setTimeout(() => setCopied(false), 2200)
    } catch {
      window.prompt('Sao chép đường dẫn thiệp:', url.toString())
    }
  }

  return (
    <aside className="explore-panel">
      <h2 className="script-title small">Merry Christmas</h2>
      <Countdown />
      <ul className="hints">
        <li>Kéo để xoay · cuộn/chụm để phóng to</li>
        <li>Chạm mặt tuyết để <b>ném bóng tuyết</b> ❄️</li>
        <li>Chạm người tuyết, cánh cụt, nhà, quà để chơi đùa</li>
        <li>Chạm cây thông đổi đèn: <b>{TREE_MODES[treeMode]}</b></li>
        <li>Chạm ông Noel để nhận quà rơi dù 🎁</li>
        <li>Chạm bầu trời để bắn pháo hoa</li>
      </ul>
      <div className="btn-row">
        <button className="pill-btn gold" onClick={() => fireworkBus.launch()}>
          <Sparkle /> Pháo hoa
        </button>
        <button
          className="pill-btn"
          onClick={() => {
            audio?.hoho()
            presentDropBus.emit(santaWorld.clone())
          }}
        >
          🎅 Thả quà
        </button>
        <button className="pill-btn" onClick={() => useStore.getState().cycleTreeMode()}>
          🎄 Đổi đèn
        </button>
      </div>
      <p className="keys">
        <kbd>Space</kbd> pháo hoa · <kbd>T</kbd> đèn · <kbd>G</kbd> quà · <kbd>M</kbd> âm thanh · <kbd>R</kbd> xem lại
      </p>
      <div className="share">
        <label htmlFor="to">Tạo thiệp gửi người thân</label>
        <div className="share-row">
          <input id="to" value={name} maxLength={40} placeholder="Tên người nhận" onChange={(e) => setName(e.target.value)} />
          <button className="icon-btn" onClick={share} aria-label="Sao chép đường dẫn thiệp" title="Sao chép đường dẫn">
            <LinkIcon />
          </button>
        </div>
        {copied && <p className="copied">Đã sao chép đường dẫn ✦</p>}
      </div>
    </aside>
  )
}
