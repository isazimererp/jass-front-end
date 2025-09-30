import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

const Pallet3DModel = ({ score = 50, expanded = false, title = 'Pallet 1' }) => {
  const mountRef = useRef(null);
  const frameRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // -------- sizes --------
    const getSize = () => {
      if (expanded) {
        return {
          width: Math.floor(window.innerWidth * 0.8),
          height: Math.floor(window.innerHeight * 0.7),
        };
      }
      const w = mount.clientWidth || 600;
      const h = mount.clientHeight || 250;
      return { width: w, height: h };
    };
    let { width, height } = getSize();

    // -------- scene --------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1f2937); // slate-800
    sceneRef.current = scene;

    // -------- camera --------
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(10, 8, 10);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // -------- renderer --------
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    // -------- lights --------
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);

    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(8, 12, 6);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 0.5;
    dir.shadow.camera.far = 60;
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 12;
    dir.shadow.camera.bottom = -12;
    scene.add(dir);

    // -------- pallet --------
    const palletGroup = new THREE.Group();

    // base do pallet
    const palletBase = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.3, 4),
      new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.8, metalness: 0.1 })
    );
    palletBase.position.y = -2;
    palletBase.castShadow = true;
    palletBase.receiveShadow = true;
    palletGroup.add(palletBase);

    // ripas
    const slatGeom = new THREE.BoxGeometry(0.3, 0.1, 4);
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x654321, roughness: 0.9, metalness: 0.05 });
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(slatGeom, slatMat);
      slat.position.set(-1.5 + i * 1.5, -2.2, 0);
      slat.castShadow = true;
      slat.receiveShadow = true;
      palletGroup.add(slat);
    }

    // saco de sabão
    function createSoapBag(x, y, z, isDefective = false) {
      const group = new THREE.Group();

      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 0.35, 0.6),
        new THREE.MeshStandardMaterial({
          color: isDefective ? 0x4169e1 : 0x0066cc,
          roughness: 0.3,
          metalness: 0.1,
        })
      );
      bag.castShadow = true;
      bag.receiveShadow = true;

      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(0.65, 0.25),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
      );
      label.position.z = 0.31;

      const logo = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.08, 0.01),
        new THREE.MeshBasicMaterial({ color: 0xff0000 })
      );
      logo.position.z = 0.32;

      group.add(bag, label, logo);
      group.position.set(x, y, z);
      return group;
    }

    const getQuality = (s) => (s < 20 ? 'pessimo' : s < 40 ? 'ruim' : s < 70 ? 'bom' : 'otimo');
    const quality = getQuality(score);

    if (quality === 'otimo') {
      for (let layer = 0; layer < 5; layer++) {
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            palletGroup.add(createSoapBag(col * 0.9 - 0.9, layer * 0.4 - 1.6, row * 0.7 - 0.7));
          }
        }
      }
    } else if (quality === 'bom') {
      for (let layer = 0; layer < 5; layer++) {
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            const ox = (Math.random() - 0.5) * 0.1;
            const oz = (Math.random() - 0.5) * 0.1;
            const bag = createSoapBag(col * 0.9 - 0.9 + ox, layer * 0.4 - 1.6, row * 0.7 - 0.7 + oz);
            if (Math.random() > 0.9) bag.rotation.y = (Math.random() - 0.5) * 0.2;
            palletGroup.add(bag);
          }
        }
      }
    } else if (quality === 'ruim') {
      for (let layer = 0; layer < 4; layer++) {
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 3; col++) {
            if (Math.random() > 0.15) {
              const ox = (Math.random() - 0.5) * 0.3;
              const oz = (Math.random() - 0.5) * 0.3;
              const bag = createSoapBag(
                col * 0.9 - 0.9 + ox,
                layer * 0.4 - 1.6 + (Math.random() - 0.5) * 0.1,
                row * 0.7 - 0.7 + oz,
                true
              );
              bag.rotation.y = (Math.random() - 0.5) * 0.4;
              bag.rotation.z = (Math.random() - 0.5) * 0.2;
              palletGroup.add(bag);
            }
          }
        }
      }
      for (let i = 0; i < 2; i++) {
        const bag = createSoapBag((Math.random() - 0.5) * 2, -1.8, (Math.random() - 0.5) * 2, true);
        bag.rotation.x = Math.random() * Math.PI;
        bag.rotation.z = Math.random() * Math.PI;
        palletGroup.add(bag);
      }
    } else {
      for (let i = 0; i < 15; i++) {
        const bag = createSoapBag((Math.random() - 0.5) * 3, Math.random() * 2 - 1.8, (Math.random() - 0.5) * 3, true);
        bag.rotation.x = (Math.random() - 0.5) * Math.PI;
        bag.rotation.y = (Math.random() - 0.5) * Math.PI;
        bag.rotation.z = (Math.random() - 0.5) * Math.PI;
        palletGroup.add(bag);
      }
      palletGroup.rotation.z = 0.15;
    }
    scene.add(palletGroup);

    // piso
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.3;
    floor.receiveShadow = true;
    scene.add(floor);

    // -------- loop --------
    let rotationSpeed = 0.005;
    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);
      palletGroup.rotation.y += rotationSpeed;
      renderer.render(scene, camera);
    };
    animate();

    // -------- interatividade --------
    const onMouseMove = (event) => {
      const rect = mount.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      rotationSpeed = 0.005 + x * 0.01;
    };
    mount.addEventListener('mousemove', onMouseMove);

    // -------- resize --------
    const resize = () => {
      ({ width, height } = getSize());
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(mount);
    window.addEventListener('resize', resize);

    // -------- cleanup --------
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      mount.removeEventListener('mousemove', onMouseMove);
      ro.disconnect();
      window.removeEventListener('resize', resize);

      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          Array.isArray(obj.material) ? obj.material.forEach((m) => m.dispose()) : obj.material.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement && mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [score, expanded]);

  return (
    <div
      ref={mountRef}
      className={`${expanded ? 'w-full h-full' : 'w-full h-64'}
        relative rounded-2xl border border-slate-200 
        bg-gradient-to-br from-gray-800 to-gray-900 shadow-card 
        overflow-hidden`}
      style={{ minHeight: expanded ? '500px' : '250px' }}
    >
      <div className="absolute top-2 left-2 text-white text-xs bg-black/50 px-2 py-1 rounded font-sans">
        Qualidade: {score}%
      </div>

      {/* título opcional em Kdam (descomente se quiser) */}
      {/* <div className="absolute top-2 right-2 text-white text-sm font-display tracking-wide">
        {title}
      </div> */}
    </div>
  );
};

export default Pallet3DModel;
