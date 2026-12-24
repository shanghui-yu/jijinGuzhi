const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const threeUrl = pathToFileURL(path.join(root, 'assets/vendor/three-0.169.0.module.min.js')).href;
const toDataUrl = src => `data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`;
const load = (file, sitterUrl) => fs.readFileSync(path.join(root, 'zh', file), 'utf8')
    .replace("'/assets/vendor/three-0.169.0.module.min.js'", JSON.stringify(threeUrl))
    .replace(/'\/zh\/calm-sitter\.js\?v=\d{8}'/, JSON.stringify(sitterUrl));

const sitterUrl = toDataUrl(load('calm-sitter.js', ''));
const crowdReady = import(toDataUrl(load('calm-crowd.js', sitterUrl)));
const ASPECTS = [0.46, 1, 1.78, 2.4];
const BOWL = { x: -1.2, z: 0.7 };

test('1~35 位同坐者都坐得下：不重叠、不压金钵、全部在木台上，人越多木台越大', async () => {
    const { planSlots, deckFor, MAX_PEERS, BASE_RADIUS } = await crowdReady;
    assert.deepEqual(deckFor([]), { a: BASE_RADIUS, b: BASE_RADIUS });
    for (const aspect of ASPECTS) {
        const slots = planSlots(aspect);
        assert.equal(slots.length, MAX_PEERS);
        const everyone = [{ x: 0, z: 0 }, ...slots];
        everyone.forEach((p, i) => {
            if (i) assert.ok(Math.hypot(p.x - BOWL.x, p.z - BOWL.z) >= 1.05, `aspect ${aspect} 座位 ${i} 压到金钵`);
            for (let j = 0; j < i; j++) {
                const gap = Math.hypot(p.x - everyone[j].x, p.z - everyone[j].z);
                assert.ok(gap >= 1.6, `aspect ${aspect} 座位 ${j}/${i} 间距只有 ${gap.toFixed(2)}`);
            }
        });
        let lastArea = 0;
        for (let n = 1; n <= MAX_PEERS; n++) {
            const { a, b } = deckFor(slots.slice(0, n));
            assert.ok(a >= BASE_RADIUS && b >= BASE_RADIUS);
            assert.ok(a * b >= lastArea - 0.02, `aspect ${aspect} 第 ${n} 人入座后木台反而变小`);
            lastArea = a * b;
            for (const p of slots.slice(0, n)) {
                for (let k = 0; k < 16; k++) {
                    const x = p.x + Math.cos(k * Math.PI / 8) * 0.9;
                    const z = p.z + Math.sin(k * Math.PI / 8) * 0.9 - (BASE_RADIUS - b);
                    assert.ok((x / a) ** 2 + (z / b) ** 2 <= 1, `aspect ${aspect} ${n} 人时有座位伸出木台`);
                }
            }
        }
    }
});

test('人群：自己坐好后才依次落座，离开不影响别人，重名与超员安全', async () => {
    const { createCrowd, MAX_PEERS } = await crowdReady;
    const THREE = await import(threeUrl);
    const crowd = createCrowd({
        deckY: 0.3,
        cushionGeometry: new THREE.BoxGeometry(1, 1, 1),
        cushionMaterial: new THREE.MeshBasicMaterial()
    });
    const cushions = crowd.group.children[3];
    const run = (seconds, open = true) => {
        for (let t = 0; t < seconds; t += 1 / 30) crowd.update(1 / 30, { elapsed: t, breath: 0.5, open, deck: crowd.deck });
        const people = crowd.group.children.slice(0, 3).reduce((sum, mesh) => sum + mesh.count, 0);
        assert.equal(people, cushions.count, '每个人都应有自己的蒲团');
        for (const mesh of crowd.group.children) assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
        return people;
    };
    const spots = () => {
        const m = new THREE.Matrix4();
        return Array.from({ length: cushions.count }, (_, i) => {
            cushions.getMatrixAt(i, m);
            return `${m.elements[12].toFixed(2)},${m.elements[14].toFixed(2)}`;
        });
    };

    crowd.setPeers([{ alias: '甲' }, { alias: '乙', avatarObj: { color: '#93c5fd' } }, { alias: '甲' }]);
    assert.equal(run(2, false), 0, '自己入座前不应出现别人');
    assert.equal(run(4), 3, '重名的两位都应落座');
    const before = spots();
    crowd.setPeers([{ alias: '甲' }, { alias: '甲' }]);
    assert.equal(run(2), 2);
    const after = spots();
    assert.equal(after.filter(s => before.includes(s)).length, 2, '留下的人不应换座位');

    crowd.setPeers(Array.from({ length: 60 }, (_, i) => ({ alias: `行者${i}` })));
    assert.equal(run(10), MAX_PEERS, '超员时只画得下的人数');
    crowd.setPeers([]);
    assert.equal(run(2), 0);
    assert.deepEqual(crowd.seats, []);
    crowd.dispose();
});
