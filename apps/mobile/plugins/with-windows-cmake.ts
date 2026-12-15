// Expo config plugin: point Gradle at a modern SDK CMake on Windows.
//
// The Android Gradle Plugin defaults to CMake 3.22.1, whose bundled ninja 1.10 cannot handle
// paths longer than 260 chars (MAX_PATH). React Native codegen object paths exceed that, so
// native builds fail with "Filename longer than 260 characters". This writes `cmake.dir` in
// local.properties to the newest installed SDK CMake >= 3.31 (ninja 1.12+, long-path aware).
//
// Requires ANDROID_HOME. No-op on macOS/Linux (CI), where MAX_PATH does not exist.
import fs from 'node:fs';
import path from 'node:path';

import { type ConfigPlugin, withDangerousMod } from 'expo/config-plugins';

const MIN_CMAKE = [3, 31];
const TAG = '[with-windows-cmake]';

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

export const withWindowsCmake: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    'android',
    (modConfig) => {
      if (process.platform !== 'win32') return modConfig;

      const sdkDir = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
      const cmakeDir = sdkDir ? resolveCmakeDir(sdkDir) : undefined;
      if (!cmakeDir) {
        console.warn(
          `${TAG} No SDK CMake >= 3.31 found under ANDROID_HOME. Native builds may fail with ` +
            `"Filename longer than 260 characters". Install it with: sdkmanager "cmake;3.31.6"`,
        );
        return modConfig;
      }

      const file = path.join(modConfig.modRequest.platformProjectRoot, 'local.properties');
      const contents = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      fs.writeFileSync(file, upsertProperty(contents, 'cmake.dir', cmakeDir));
      return modConfig;
    },
  ]);
