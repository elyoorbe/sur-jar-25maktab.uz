import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ANDROID_DIR = path.join(ROOT, 'android-apk');
const DIST_DIR = path.join(ROOT, 'dist');
const WORK_DIR = '/tmp/maktab25-apk';
const OUT_APK = path.join(ROOT, 'public', '25-maktab.apk');
const KEYSTORE_PATH = path.join(ANDROID_DIR, 'maktab25-release.jks');
const KEYSTORE_PASS = 'Maktab25Key2026!';
const KEY_ALIAS = 'maktab25';

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

function findAndroidJar() {
  const candidates = [
    '/usr/lib/android-sdk/platforms/android-23/android.jar',
    '/usr/lib/android-sdk/platforms/android-34/android.jar',
    '/usr/lib/android-sdk/platforms/android-33/android.jar',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('android.jar not found under /usr/lib/android-sdk/platforms');
}

function copyFilteredDist(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (
      entry.name === 'aistudio' ||
      entry.name === '_headers' ||
      entry.name.endsWith('.apk') ||
      entry.name.endsWith('.mobileconfig')
    ) {
      continue;
    }
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFilteredDist(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.log('Building Vite dist bundle first...');
    run('npm', ['run', 'build']);
  }

  const androidJar = findAndroidJar();
  fs.rmSync(WORK_DIR, { recursive: true, force: true });

  const genDir = path.join(WORK_DIR, 'gen');
  const objDir = path.join(WORK_DIR, 'obj');
  const binDir = path.join(WORK_DIR, 'bin');
  const resDir = path.join(WORK_DIR, 'res');
  const assetsWwwDir = path.join(WORK_DIR, 'assets', 'www');

  fs.mkdirSync(genDir, { recursive: true });
  fs.mkdirSync(objDir, { recursive: true });
  fs.mkdirSync(binDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });

  // Copy Android resources & launcher icons
  fs.cpSync(path.join(ANDROID_DIR, 'res'), resDir, { recursive: true });
  const mipmapDirs = [
    ['mipmap-mdpi', 'pwa-192x192.png'],
    ['mipmap-hdpi', 'pwa-192x192.png'],
    ['mipmap-xhdpi', 'pwa-192x192.png'],
    ['mipmap-xxhdpi', 'pwa-192x192.png'],
    ['mipmap-xxxhdpi', 'pwa-512x512.png'],
  ];
  for (const [dirName, iconFile] of mipmapDirs) {
    const targetDir = path.join(resDir, dirName);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.copyFileSync(
      path.join(ROOT, 'public', iconFile),
      path.join(targetDir, 'ic_launcher.png')
    );
  }

  // Copy built web app into assets/www (excluding debug screenshots & existing .apk)
  copyFilteredDist(DIST_DIR, assetsWwwDir);

  const manifestPath = path.join(ANDROID_DIR, 'AndroidManifest.xml');

  // 1. Generate R.java
  run('aapt', [
    'package',
    '-f',
    '-m',
    '-J',
    genDir,
    '-M',
    manifestPath,
    '-S',
    resDir,
    '-I',
    androidJar,
  ]);

  // 2. Compile Java sources targeting Java 8 bytecode for dx compatibility
  const javaFiles = [
    path.join(genDir, 'uz', 'maktab25', 'app', 'R.java'),
    path.join(ANDROID_DIR, 'src', 'uz', 'maktab25', 'app', 'MainActivity.java'),
  ];
  run('javac', [
    '-source',
    '1.8',
    '-target',
    '1.8',
    '-encoding',
    'UTF-8',
    '-bootclasspath',
    androidJar,
    '-d',
    objDir,
    ...javaFiles,
  ]);

  // 3. Convert .class files into Dalvik classes.dex
  const dexPath = path.join(binDir, 'classes.dex');
  const dxBin = fs.existsSync('/usr/bin/dalvik-exchange') ? 'dalvik-exchange' : 'dx';
  run(dxBin, ['--dex', `--output=${dexPath}`, objDir]);

  // 4. Package resources + assets + classes.dex into unaligned APK
  const unalignedApk = path.join(WORK_DIR, 'unaligned.apk');
  run('aapt', [
    'package',
    '-f',
    '-M',
    manifestPath,
    '-S',
    resDir,
    '-A',
    path.join(WORK_DIR, 'assets'),
    '-I',
    androidJar,
    '-F',
    unalignedApk,
    binDir,
  ]);

  // 5. Zipalign on 4-byte boundary
  const alignedApk = path.join(WORK_DIR, 'aligned.apk');
  run('zipalign', ['-f', '-p', '4', unalignedApk, alignedApk]);

  // 6. Ensure signing keystore exists
  if (!fs.existsSync(KEYSTORE_PATH)) {
    run('keytool', [
      '-genkeypair',
      '-noprompt',
      '-keystore',
      KEYSTORE_PATH,
      '-alias',
      KEY_ALIAS,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storepass',
      KEYSTORE_PASS,
      '-keypass',
      KEYSTORE_PASS,
      '-dname',
      'CN=25-sonli maktab, OU=IT, O=Maktab 25, L=Tashkent, C=UZ',
    ]);
  }

  // 7. Sign APK (APK Signature Scheme v1 + v2 + v3)
  run('apksigner', [
    'sign',
    '--ks',
    KEYSTORE_PATH,
    '--ks-key-alias',
    KEY_ALIAS,
    '--ks-pass',
    `pass:${KEYSTORE_PASS}`,
    '--key-pass',
    `pass:${KEYSTORE_PASS}`,
    '--out',
    OUT_APK,
    alignedApk,
  ]);

  // 8. Verify signature and manifest
  run('apksigner', ['verify', '--verbose', OUT_APK]);
  const stat = fs.statSync(OUT_APK);
  console.log(`\nBuilt signed APK: ${OUT_APK} (${(stat.size / 1024).toFixed(1)} KB)`);
}

main();
