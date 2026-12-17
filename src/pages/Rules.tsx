import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ColorShape } from "../components/ColorShape";
import { GuidedGame } from "../components/GuidedGame";
import { SHAPE_NAMES } from "../core/constants";
import "./Setup.css";
import "./Game.css";
import "./Rules.css";

export function Rules() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <main className="setup rules">
      <article className="setup-panel">
        <header>
          <Link to="/" className="setup-back">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
            首页
          </Link>
          <h1>游玩说明</h1>
          <div className="setup-shapes" aria-hidden="true">
            {SHAPE_NAMES.map((name, i) => <ColorShape key={name} index={i} size={12} />)}
          </div>
        </header>
        <div className="rules-content">
          <section>
            <h2>找出唯一的三位密码</h2>
            <p>按<span className="whitespace-nowrap">{SHAPE_NAMES.map((name, i) => (
              <span key={name} className="rule-symbol" role="img" aria-label={name}><ColorShape index={i} size={14} /></span>
            ))}</span>的顺序填写密码。每位可选 1 到 5，数字可以重复。</p>
            <p>每个字母代表一个验证器。标准卡列出了它可能检查的条件，其中只有一个生效，整局不变。</p>
            <p>你的目标是通过提问和推理，找出<strong>唯一能通过所有验证器的密码</strong>。</p>
            <p><strong>每个验证器都不可少。</strong>去掉任意一个，就会有至少两个密码符合剩下的条件。</p>
          </section>
          <section>
            <h2>每轮用一组数字，最多问三次</h2>
            <p>选好本轮的测试密码，点「锁定密码」。再选一个字母，点「测试」向对应的验证器提问。</p>
            <p>本轮还没提问时，可以点「修改密码」重新选数。</p>
            <p><strong className="pass">绿色</strong>表示测试密码符合这个验证器的条件，<strong className="fail">红色</strong>表示不符合。两种结果都能帮你排除选项。</p>
            <p>正式游戏中，每个验证器每轮只能问一次。问过一次就能点「下一轮」更换测试密码。</p>
          </section>
          <GuidedGame />
          <section className="rules-tips">
            <h2>开始游戏前</h2>
            <details>
              <summary>怎样读历史记录？</summary>
              <p>每行代表一轮。图形下方是测试密码，字母下方是验证器的回答。绿色 ✓ 表示通过，红色 ✕ 表示未通过，空白表示没问。</p>
              <p>整行橙色方块代表答错产生的惩罚轮，不计提问次数。</p>
            </details>
            <details>
              <summary>怎样用数字标记排除和确认？</summary>
              <p>在对应图形那一列，点一下数字会划掉它，再点一下会标绿确认，第三次恢复。比如确定某一位是偶数，就可以划掉这一列的 1、3、5。标记只帮你记住推理过程，不影响测试或提交。</p>
            </details>
            <details>
              <summary>什么时候可以提交答案？</summary>
              <p>推理出密码就能点「提交答案」，不用问满三次，也不用逐个测试所有验证器。答对或选择「查看答案」后游戏结束。</p>
              <p>普通游戏和每日挑战中，<strong>每答错一次，额外增加 1 轮惩罚。</strong>本轮立即结束，继续推理时重新选数。引导试玩不计惩罚。</p>
              <p>答对后可以展开「答案解析」，查看每个验证器对应的标准卡和条件。关闭结算框可以复盘。</p>
            </details>
            <details>
              <summary>怎样才算打败图灵机？</summary>
              <p>结算轮数等于实际提问的轮数加上惩罚轮数。先比结算轮数，轮数相同再比提问次数，平局也算你赢。</p>
              <p>例如第 1 轮提问两次后答错，第 2 轮记为惩罚。第 3 轮如果直接答对，没有再提问，最终成绩就是 2 轮 2 问。</p>
            </details>
            <details>
              <summary>经典、极限和噩梦有什么区别？</summary>
              <p>经典模式下，每个验证器对应一张标准卡。极限模式下，每个验证器对应两张标准卡，只有一张生效。噩梦模式下，标准卡按编号排列，你还要推断每张标准卡对应哪个验证器。</p>
            </details>
            <details>
              <summary>怎样利用唯一解和无冗余来推理？</summary>
              <p>假如一个验证器要求某一位是 3，另一个要求同一位是奇数。3 一定是奇数，去掉第二个条件也不会改变结果。所以这两个条件不可能同时生效。</p>
              <p>如果一个条件就能确定整个密码，其他验证器都会变得多余。比如「三个数字都是 3」只对应一种密码，可以直接排除这个选项。</p>
            </details>
          </section>
          <footer>
            <Link to="/setup" className="setup-key setup-start">开始新游戏</Link>
            <a href={`${import.meta.env.BASE_URL}rules_CNS.pdf`} target="_blank" rel="noopener noreferrer">查看原版规则（PDF）↗</a>
          </footer>
        </div>
      </article>
    </main>
  );
}
