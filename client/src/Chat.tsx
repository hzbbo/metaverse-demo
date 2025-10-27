import { useEffect, useState } from "react";
import { getSocket } from "./net";

export default function Chat() {
  const socket = getSocket();
  const [log, setLog] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const socket = getSocket();
    const onChat = (m: { id: string; msg: string; ts: number }) => {
      setLog((prev) => [...prev, `${m.id.slice(0, 4)}: ${m.msg}`].slice(-80));
    };
    socket.on("chat", onChat);

    return () => {
      socket.off("chat", onChat); // ✅ 정리만 하고 아무 것도 반환하지 않음
      // socket.disconnect();       // (원하면) 컴포넌트 생명주기에 맞게 끊을 때만
    };
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        left: 10,
        bottom: 10,
        width: 320,
        background: "#0008",
        padding: 8,
        color: "#fff",
        fontFamily: "monospace",
        borderRadius: 8,
      }}
    >
      <div
        style={{ height: 140, overflow: "auto", marginBottom: 6, fontSize: 12 }}
      >
        {log.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!msg.trim()) return;
          socket.emit("chat", msg);
          setMsg("");
        }}
      >
        <input
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="메시지 입력… (Enter)"
          style={{
            width: "100%",
            padding: 6,
            borderRadius: 6,
            border: "none",
            outline: "none",
          }}
        />
      </form>
    </div>
  );
}
