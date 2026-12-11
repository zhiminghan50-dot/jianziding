import React from 'react';
import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="ddz-modal-backdrop" onClick={onClose}>
      <div
        className="glass-panel scroll-y"
        style={{
          width: '100%',
          maxWidth: 660,
          maxHeight: '90%',
          padding: '14px 18px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255,226,138,0.22)',
            paddingBottom: 8,
            marginBottom: 10,
          }}
        >
          <h3 style={{ margin: 0, color: '#ffe88e', fontSize: 16 }}>
            🎴 黄骅尖子顶（打娘娘）规则速查
          </h3>
          <button
            className="ddz-btn-ghost"
            style={{ padding: 5 }}
            onClick={onClose}
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 12,
            fontSize: 12.5,
            lineHeight: 1.55,
          }}
        >
          <div>
            <strong style={{ color: '#ffe28a' }}>1. 3～6 人分组方式</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 16, color: '#dfece4' }}>
              <li><b>3 人扣三张</b>：54 张留 3 张底牌，叫庄拿底牌者 1 打 2。</li>
              <li><b>4 人经典</b>：去双王 52 张，<b>红桃 A + 方块 A</b> 同队；一人抓双红 A 可指定队友牌或<b>独打（×2）</b>。</li>
              <li><b>5 / 6 人局</b>：54 张牌，抓<b>大王 + 小王</b>的 2 人一伙对抗其余玩家；一人抓双王可叫牌或独打。</li>
            </ul>
          </div>

          <div>
            <strong style={{ color: '#ffe28a' }}>2. 大小与合法牌型</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 16, color: '#dfece4' }}>
              <li><b>黑桃 4 先出</b>，逆时针出牌。</li>
              <li>点数：<b>大王 &gt; 小王 &gt; 3 &gt; 2 &gt; A &gt; K &gt; … &gt; 5 &gt; 4</b></li>
              <li><b>单顺</b> 3 张起连、<b>连对</b> 3 对起连（仅限 4～A，不含 2、3、王）。</li>
              <li>不支持三带：<b>三张同点数即炸弹</b>。</li>
            </ul>
          </div>

          <div>
            <strong style={{ color: '#ffe28a' }}>3. 黄骅王牌与启炸</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 16, color: '#dfece4' }}>
              <li><b style={{ color: '#ff8a8a' }}>🔥 对红五（♥5 + ♦5）</b>：全场绝对最大，通杀双王及所有炸弹（三张 5 仅算普通三张炸弹）。</li>
              <li><b>👑 双王 &gt; 💥 四张轰 &gt; 💣 三张炸弹</b>。</li>
              <li><b style={{ color: '#7ef3ff' }}>⚡ 对红四 · 启炸（♥4 + ♦4）</b>：面对别家<b>三张炸弹或四张轰</b>时，直接把对方炸弹收进自己手牌，打出的对红四留在桌上按<b>对 4</b>算，由下家出对 5 或更大的牌接牌！</li>
            </ul>
          </div>

          <div>
            <strong style={{ color: '#ffe28a' }}>4. 胜负模式（房主自选）</strong>
            <ul style={{ margin: '4px 0 0', paddingLeft: 16, color: '#dfece4' }}>
              <li><b>首出即胜</b>：本队任一人先出完手牌，整队立刻胜。</li>
              <li><b>全员出完</b>：本队全员跑完才算赢，支持队友<b>接风</b>与<b>完胜双扣 ×2</b>。</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
