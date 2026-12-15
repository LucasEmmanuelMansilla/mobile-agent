// Expo config plugin: make local Android builds work on Windows.
//
// 1. Writes `sdk.dir` so Gradle finds the SDK even without ANDROID_HOME.
// 2. Writes `cmake.dir` pointing at the newest installed SDK CMake >= 3.31. The default
//    CMake 3.22.1 ships ninja 1.10, which cannot handle paths longer than 260 chars
//    (MAX_PATH), and React Native codegen object paths exceed that.
//
// No-op on macOS/Linux (CI), where neither problem exists.
import fs from 'node:fs';
import path from 'node:path';

import { type ConfigPlugin, withDangerousMod } from 'expo/config-plugins';

const MIN_CMAKE = [3, 31];
const TAG = '[with-windows-native-toolchain]';

function resolveSdkDir(): string | undefined {
  const { ANDROID_HOME, ANDROID_SDK_ROOT, LOCALAPPDATA } = process.env;
  const candidates = [
    ANDROID_HOME,
    ANDROID_SDK_ROOT,
    LOCALAPPDATA ? path.join(LOCALAPPDATA, 'Android', 'Sdk') : undefined,
  ];
  return candidates.find((dir): dir is string => !!dir && fs.existsSync(dir));
}

function parseVersion(name: string): number[] {
  return name.split('.').map((part) => Number.parseInt(part, 10));
}

function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function resolveCmakeDir(sdkDir: string): string | undefined {
  const cmakeRoot = path.join(sdkDir, 'cmake');
  if (!fs.existsSync(cmakeRoot)) return undefined;
  const newest = fs
    .readdirSync(cmakeRoot)
    .filter((name) => /^\d+(\.\d+)+$/.test(name))
    .filter((name) => compareVersions(parseVersion(name), MIN_CMAKE) >= 0)
    .sort((a, b) => compareVersions(parseVersion(b), parseVersion(a)))[0];
  return newest ? path.join(cmakeRoot, newest) : undefined;
}

// local.properties is a Java properties file: backslashes and colons must be escaped.
function escapeProperty(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
}

function upsertProperty(contents: string, key: string, value: string): string {
  const line = `${key}=${escapeProperty(value)}`;
  const pattern = new RegExp(`^${key.replace('.', '\\.')}=.*$`, 'm');
  if (pattern.test(contents)) return contents.replace(pattern, line);
  const separator = contents && !contents.endsWith('\n') ? '\n' : '';
  return `${contents}${separator}${line}\n`;
}

export const withWindowsNativeToolchain: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'android',
    (modConfig) => {
      if (process.platform !== 'win32') return modConfig;

      const sdkDir = resolveSdkDir();
      if (!sdkDir) {
        console.warn(`${TAG} Android SDK not found; skipping.`);
        return modConfig;
      }

      const file = path.join(modConfig.modRequest.platformProjectRoot, 'local.properties');
      let contents = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      contents = upsertProperty(contents, 'sdk.dir', sdkDir);

      const cmakeDir = resolveCmakeDir(sdkDir);
      if (cmakeDir) {
        contents = upsertProperty(contents, 'cmake.dir', cmakeDir);
      } else {
        console.warn(
          `${TAG} No SDK CMake >= 3.31 found. Native builds may fail with "Filename longer ` +
            `than 260 characters". Install it with: sdkmanager "cmake;3.31.6"`,
        );
      }

      fs.writeFileSync(file, contents);
      return modConfig;
    },
  ]);
