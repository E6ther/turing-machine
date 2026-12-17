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
          <h1>规则说明</h1>
          <div className="setup-shapes" aria-hidden="true">
            {SHAPE_NAMES.map((name, i) => <ColorShape key={name} index={i} size={12} />)}
          </div>
        </header>
        <div className="rules-content">
          <section>
            <h2>找出唯一的三位密码</h2>
            <p>按<span className="whitespace-nowrap">{SHAPE_NAMES.map((name, i) => (
              <span key={name} className="rule-symbol" role="img" aria-label={name}><ColorShape index={i} size={14} /></span>
            ))}</span>的顺序各选一个 1 到 5 的数字，数字可以重复。</p>
            <p>每个验证器都会从标准卡上选定一个条件，整局不变。每道题都<strong>只有一个密码</strong>能通过所有验证器。</p>
            <p><strong>每个验证器都不可少。</strong>去掉任意一个，就会有至少两个密码符合剩下的条件。</p>
          </section>
          <section>
            <h2>每轮用一组数字，最多问三次</h2>
            <p>点「验证密码」锁定本轮数字，选字母后点「测试」。每个字母每轮只能问一次，问过一次就能换到下一轮。</p>
            <p><strong className="pass">绿色</strong>表示符合这个验证器的条件，<strong className="fail">红色</strong>表示不符合。两种结果都能帮你排除选项。</p>
          </section>
          <GuidedGame />
          <section className="rules-tips">
            <h2>开始游戏前</h2>
            <details>
              <summary>怎样读历史记录？</summary>
              <p>每一行代表一轮。三个图形下面是这一轮测试的数字，字母下面的绿色 ✓ 表示通过，红色 ✕ 表示未通过，空白表示没问。例如同一行 A 是 ✕、B 是 ✓，说明这组数字不符合 A 的条件，但符合 B 的条件。</p>
            </details>
            <details>
              <summary>怎样用数字标记排除和确认？</summary>
              <p>在对应图形那一列，点一下数字会划掉它，再点一下会标绿确认，第三次恢复。比如确定某一位是偶数，就可以划掉这一列的 1、3、5。标记只帮你记住推理过程，不影响测试或提交。</p>
            </details>
            <details>
              <summary>什么时候可以提交答案？</summary>
              <p>正式游戏中，只要推理出了密码，就能点「提交答案」，不用问满三次，也不用逐个测试所有验证器。答错可以继续推理，答对或选择「查看答案」后游戏结束。隐藏结算框可以复盘。</p>
            </details>
            <details>
              <summary>怎样才算打败图灵机？</summary>
              <p>答对后先比轮数，轮数相同再比提问次数，平局也算你赢。比如图灵机用了 3 轮 9 问，你用 3 轮 8 问就赢了，4 轮 7 问则输了。</p>
            </details>
            <details>
              <summary>经典、极限和噩梦有什么区别？</summary>
              <p>经典模式下，一个字母对应一张标准卡。极限模式给每个字母两张卡，只有一张生效。噩梦模式把卡片按编号排列，你还要推断每个字母对应哪张卡。</p>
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
