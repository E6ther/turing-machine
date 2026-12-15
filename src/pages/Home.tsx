import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import decoder from "../assets/decoder.svg";
import "./Home.css";

export function Home() {
  const navigate = useNavigate();

  useEffect(() => {
    try {
      const raw = localStorage.getItem("turing-machine-game");
      if (raw) {
        const data = JSON.parse(raw);
        if (data?.state?.phase === "playing") {
          navigate("/game", { replace: true });
        }
      }
    } catch {
      // 无法读取本地进度时，仍允许从首页开始游戏。
    }
  }, [navigate]);

  return (
    <div className="home">
      <main className="home-menu">
        <img className="home-decoder" src={decoder} width="440" height="276" alt="" />
        <h1>Turing Machine</h1>
        <p className="home-intro">向验证器提问，找出唯一的三位密码</p>
        <div className="home-actions">
          <button onClick={() => navigate("/setup")}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
              <path d="M5 4.8a2 2 0 0 1 3-1.73l12.45 7.2a2 2 0 0 1 0 3.46L8 20.93a2 2 0 0 1-3-1.73z" />
            </svg>
            开始新游戏
          </button>
          <a href={`${import.meta.env.BASE_URL}rules_CNS.pdf`} target="_blank" rel="noopener noreferrer">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M12 6Q8 3 2 4.5v14Q8 17 12 20q4-3 10-1.5v-14Q16 3 12 6v14" />
            </svg>
            规则说明
          </a>
        </div>
      </main>
      <footer>
        题目来自{" "}
        <a href="https://turingmachine.info/" target="_blank" rel="noopener noreferrer">
          Turing Machine 官网
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 13 13 3M4 3h9v9" />
          </svg>
        </a>
      </footer>
    </div>
  );
}
