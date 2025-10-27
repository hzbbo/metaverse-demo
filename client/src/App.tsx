import { useEffect, useRef } from "react";
import {
  Engine,
  Scene,
  Vector3,
  HemisphericLight,
  MeshBuilder,
  Quaternion,
  AbstractMesh,
  FollowCamera,
} from "@babylonjs/core";
import { SceneLoader } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders";
import { getSocket } from "./net";
import Chat from "./Chat";

type Peer = { mesh: AbstractMesh; targetPos: Vector3; targetRot: Quaternion };

// 아바타 경로 (client/public/avatar.glb 넣었으면 이대로)
const AVATAR_URL = "/avatar.glb";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    // 엔진/씬
    const engine = new Engine(canvasRef.current, true);
    const scene = new Scene(engine);

    // 바닥 + 조명
    new HemisphericLight("light", new Vector3(0, 1, 0), scene);
    MeshBuilder.CreateGround("ground", { width: 30, height: 30 }, scene);

    // 내 아바타(초기 박스 → GLB 로드 후 교체)
    let me: AbstractMesh = MeshBuilder.CreateBox("me", { size: 1 }, scene);
    me.position.y = 0.5;

    // 3인칭 추적 카메라
    const cam = new FollowCamera("cam", new Vector3(0, 3, -6), scene);
    cam.lockedTarget = me; // 추적 대상
    cam.radius = 6; // 뒤로 거리
    cam.heightOffset = 2; // 위로 높이
    cam.rotationOffset = 0; // 좌우 각도
    cam.attachControl(true);

    // 아바타(GLB) 로드 (실패하면 박스 유지)
    SceneLoader.ImportMesh("", "", AVATAR_URL, scene, (meshes) => {
      const root = meshes.find((m) => m.name !== "ground") as
        | AbstractMesh
        | undefined;
      if (root) {
        me.dispose();
        me = root;
        me.name = "me";
        me.position.set(0, 0, 0);
        cam.lockedTarget = me; // 교체 후 카메라 타겟 갱신
      }
    });

    // 입력 처리
    const keys = { w: false, a: false, s: false, d: false };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "w") keys.w = true;
      if (e.key === "s") keys.s = true;
      if (e.key === "a") keys.a = true;
      if (e.key === "d") keys.d = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "w") keys.w = false;
      if (e.key === "s") keys.s = false;
      if (e.key === "a") keys.a = false;
      if (e.key === "d") keys.d = false;
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    // 소켓
    const socket = getSocket();
    const peers = new Map<string, Peer>();

    // 원격 유저 상태 수신 (목표값만 갱신 → 렌더에서 보간)
    const onState = (st: { id: string; pos: number[]; rot: number[] }) => {
      if (st.id === socket.id) return;
      let p = peers.get(st.id);
      if (!p) {
        const m = MeshBuilder.CreateBox(st.id, { size: 1 }, scene);
        m.position.y = 0.5;
        p = { mesh: m, targetPos: new Vector3(), targetRot: new Quaternion() };
        peers.set(st.id, p);
      }
      p.targetPos.set(st.pos[0], st.pos[1], st.pos[2]);
      p.targetRot.copyFrom(Quaternion.FromArray(st.rot));
    };

    const onLeave = ({ id }: { id: string }) => {
      const p = peers.get(id);
      if (p) {
        p.mesh.dispose();
        peers.delete(id);
      }
    };

    socket.on("state", onState);
    socket.on("leave", onLeave);

    // 이동 + 원격 보간
    const speed = 0.08;
    scene.onBeforeRenderObservable.add(() => {
      // 카메라 기준 전후/좌우 벡터
      const forward = cam.getFrontPosition(1).subtract(cam.position);
      forward.y = 0;
      forward.normalize();
      const right = new Vector3(forward.z, 0, -forward.x);

      let delta = new Vector3();
      if (keys.w) delta.addInPlace(forward);
      if (keys.s) delta.addInPlace(forward.scale(-1));
      if (keys.a) delta.addInPlace(right.scale(-1));
      if (keys.d) delta.addInPlace(right);

      if (delta.lengthSquared() > 0) {
        delta = delta.normalize().scale(speed);
        me.position.addInPlace(delta);
        me.lookAt(me.position.add(delta));
      }

      // 원격 유저 보간 (부드럽게)
      const alpha = 0.15; // 0~1 (클수록 빨리 따라감)
      peers.forEach((p) => {
        p.mesh.position = Vector3.Lerp(p.mesh.position, p.targetPos, alpha);
        const curQ = p.mesh.rotationQuaternion ?? Quaternion.Identity();
        p.mesh.rotationQuaternion = Quaternion.Slerp(curQ, p.targetRot, alpha);
      });
    });

    // 내 상태 전송(80ms)
    const tick = setInterval(() => {
      const q =
        me.rotationQuaternion ??
        Quaternion.FromEulerAngles(me.rotation.x, me.rotation.y, me.rotation.z);
      socket.emit("state", {
        pos: [me.position.x, me.position.y, me.position.z],
        rot: [q.x, q.y, q.z, q.w],
      });
    }, 80);

    // 리사이즈
    const handleResize = () => engine.resize();
    window.addEventListener("resize", handleResize);

    // 클린업
    return () => {
      clearInterval(tick);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("resize", handleResize);
      socket.off("state", onState);
      socket.off("leave", onLeave);
      engine.dispose();
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{ width: "100vw", height: "100vh", display: "block" }}
      />
      <Chat />
    </>
  );
}
