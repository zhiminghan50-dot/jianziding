import React from 'react';
import { X } from 'lucide-react';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card scroll-y"
        style={{
          width: '100%',
          maxWidth: 540,
          maxHeight: '86vh',
          padding: '20px 22px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255,226,138,0.22)',
            paddingBottom: 12,
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: 0, color: '#ffe28a', fontSize: 19 }}>
            🎴 黄骅尖子顶（打娘娘）规则速查
          </h3>
          <button
            className="ghost-btn"
            style={{ padding: 6 }}
            onClick={onClose}
            aria-label="关闭"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 14, fontSize: 13.5, lineHeight: 1.65 }}>
          <section>
            <strong style={{ color: '#ffe28a' }}>1. 3～6 人分组方式</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: '#dfece4' }}>
              <li>
                <b>3 人局（扣三张）</b>：54 张牌，每人 17 张留 3 张底牌，叫庄拿底牌者 1 打 2。
              </li>
              <li>
                <b>4 人经典局</b>：去双王共 52 张，<b>红桃 A + 方块 A</b> 同队（2v2）；若一人同时抓到两张红 A，可指定一张普通牌找队友或选择<b>独打（×2）</b>。
              </li>
              <li>
                <b>5 人 / 6 人局</b>：54 张牌，抓<b>大王 + 小王</b>的 2 人一伙对抗其余玩家；一人抓双王同样可指定队友或独打。
              </li>
            </ul>
          </section>

          <section>
            <strong style={{ color: '#ffe28a' }}>2. 首出与点数大小</strong>
            <p style={{ margin: '6px 0 0', color: '#dfece4' }}>
              每局由持有<b>黑桃 4</b>的玩家先出牌，按<b>逆时针</b>顺序跟牌。
              <br />
              单牌大小：<b>大王 &gt; 小王 &gt; 3 &gt; 2 &gt; A &gt; K &gt; Q &gt; J &gt; 10 &gt; 9 &gt; 8 &gt; 7 &gt; 6 &gt; 5 &gt; 4</b>
            </p>
          </section>

          <section>
            <strong style={{ color: '#ffe28a' }}>3. 合法牌型</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: '#dfece4' }}>
              <li><b>单牌 / 对子</b>：相同牌型且点数更大可压。</li>
              <li><b>单顺</b>：<b>3 张及以上</b>连续单牌（仅限 4～A，不含 2、3、王）。</li>
              <li><b>连对</b>：<b>3 对及以上</b>连续对子（仅限 4～A，不含 2、3、王）。</li>
              <li><b>不支持三带</b>：三张同点数直接视为炸弹。</li>
            </ul>
          </section>

          <section>
            <strong style={{ color: '#ffe28a' }}>4. 炸弹层级与黄骅王牌</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: '#dfece4' }}>
              <li>
                <b style={{ color: '#ff8a8a' }}>🔥 对红五（♥5 + ♦5）</b>：全场绝对最大，通杀双王及所有炸弹（注意：三张 5 只算普通三张炸弹）。
              </li>
              <li><b>👑 双王（大王 + 小王）</b>：仅次于对红五。</li>
              <li><b>💥 四张轰</b>：四张同点（3333 最大，4444 最小），大过所有三张炸弹。</li>
              <li><b>💣 三张炸弹</b>：三张同点即可炸任意常规牌型。</li>
              <li>
                <b style={{ color: '#7ef3ff' }}>⚡ 对红四 · 启炸（♥4 + ♦4）</b>：当别家打出<b>三张炸弹或四张轰</b>时，可出对红四直接“启炸”——把桌上的炸弹全部收进自己手牌，并立刻接管牌权！
              </li>
            </ul>
          </section>

          <section>
            <strong style={{ color: '#ffe28a' }}>5. 胜负模式（房主建房自选）</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: '#dfece4' }}>
              <li><b>首出即胜</b>：本队任意一人率先出完手牌，全队立即获胜。</li>
              <li><b>全员出完</b>：本队所有成员都跑完才算赢（支持队友<b>接风</b>，对手无一人出完享<b>完胜双扣 ×2</b>）。</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
