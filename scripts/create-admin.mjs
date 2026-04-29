#!/usr/bin/env node

/**
 * 管理员账号管理脚本
 *
 * 用法:
 *   node scripts/create-admin.mjs                                    # 交互模式
 *   node scripts/create-admin.mjs -u admin -p yourpass               # 创建管理员
 *   node scripts/create-admin.mjs --reset -u admin -p newpass        # 重置密码
 *   node scripts/create-admin.mjs --list                             # 列出所有管理员
 *   node scripts/create-admin.mjs --delete -u admin                  # 删除管理员
 *   node scripts/create-admin.mjs --verify -u admin -p yourpass      # 验证密码
 */

import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createInterface } from 'readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DB_PATH = join(__dirname, '..', 'server', 'database', 'stock-diagnosis.db');

function openDb() {
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL');
  return db;
}

function generateId() {
  return `admin_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
}

function listAdmins(db) {
  const rows = db.prepare('SELECT id, username, created_at, last_login_at FROM admin_users').all();
  if (rows.length === 0) {
    console.log('\n📭 没有管理员账号\n');
    return;
  }
  console.log(`\n📋 管理员列表 (共 ${rows.length} 个):\n`);
  for (const row of rows) {
    console.log(`  👤 ${row.username}`);
    console.log(`     创建时间: ${row.created_at || '-'}`);
    console.log(`     最后登录: ${row.last_login_at || '-'}`);
    console.log();
  }
}

async function createAdmin(db, username, password) {
  if (!username || !password) {
    console.error('❌ 用户名和密码不能为空');
    process.exit(1);
  }
  if (password.length < 6) {
    console.error('❌ 密码长度至少6位');
    process.exit(1);
  }

  const existing = db.prepare('SELECT id FROM admin_users WHERE username = ?').get(username);
  if (existing) {
    console.error(`❌ 用户名 "${username}" 已存在，如需修改密码请使用 --reset`);
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 10);
  const id = generateId();
  db.prepare('INSERT INTO admin_users (id, username, password_hash) VALUES (?, ?, ?)').run(id, username, hash);
  console.log(`\n✅ 管理员账号创建成功!`);
  console.log(`   用户名: ${username}`);
  console.log(`   密码:   ${'*'.repeat(password.length)}\n`);
}

async function resetPassword(db, username, newPassword) {
  if (!username || !newPassword) {
    console.error('❌ 用户名和新密码不能为空');
    process.exit(1);
  }
  if (newPassword.length < 6) {
    console.error('❌ 密码长度至少6位');
    process.exit(1);
  }

  const existing = db.prepare('SELECT id FROM admin_users WHERE username = ?').get(username);
  if (!existing) {
    console.error(`❌ 用户名 "${username}" 不存在`);
    process.exit(1);
  }

  const hash = await bcrypt.hash(newPassword, 10);
  db.prepare('UPDATE admin_users SET password_hash = ? WHERE username = ?').run(hash, username);
  console.log(`\n✅ 密码重置成功!`);
  console.log(`   用户名: ${username}`);
  console.log(`   新密码: ${'*'.repeat(newPassword.length)}\n`);
}

function deleteAdmin(db, username) {
  if (!username) {
    console.error('❌ 用户名不能为空');
    process.exit(1);
  }

  const existing = db.prepare('SELECT id FROM admin_users WHERE username = ?').get(username);
  if (!existing) {
    console.error(`❌ 用户名 "${username}" 不存在`);
    process.exit(1);
  }

  db.prepare('DELETE FROM admin_users WHERE username = ?').run(username);
  console.log(`\n✅ 管理员账号 "${username}" 已删除\n`);
}

async function verifyPassword(db, username, password) {
  const user = db.prepare('SELECT password_hash FROM admin_users WHERE username = ?').get(username);
  if (!user) {
    console.error(`❌ 用户名 "${username}" 不存在`);
    process.exit(1);
  }
  const match = await bcrypt.compare(password, user.password_hash);
  if (match) {
    console.log(`\n✅ 密码验证通过!\n`);
  } else {
    console.log(`\n❌ 密码不匹配\n`);
  }
}

// --- Interactive mode ---

function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question, answer => { rl.close(); resolve(answer.trim()); }));
}

async function interactiveMode(db) {
  console.log('\n🔧 管理员账号管理工具\n');
  console.log('  1. 创建新管理员');
  console.log('  2. 重置密码');
  console.log('  3. 删除管理员');
  console.log('  4. 列出所有管理员');
  console.log('  5. 验证密码');
  console.log('  0. 退出\n');

  const choice = await ask('请选择操作 [1-5, 0]: ');

  switch (choice) {
    case '1': {
      const username = await ask('用户名: ');
      const password = await ask('密码: ');
      await createAdmin(db, username, password);
      break;
    }
    case '2': {
      const username = await ask('用户名: ');
      const newPassword = await ask('新密码: ');
      await resetPassword(db, username, newPassword);
      break;
    }
    case '3': {
      const username = await ask('要删除的用户名: ');
      const confirm = await ask(`确认删除 "${username}"? (y/N): `);
      if (confirm.toLowerCase() === 'y') {
        deleteAdmin(db, username);
      } else {
        console.log('已取消');
      }
      break;
    }
    case '4': {
      listAdmins(db);
      break;
    }
    case '5': {
      const username = await ask('用户名: ');
      const password = await ask('密码: ');
      await verifyPassword(db, username, password);
      break;
    }
    default:
      console.log('退出');
  }
}

// --- CLI parsing ---

function parseArgs() {
  const args = process.argv.slice(2);
  const result = { username: '', password: '', reset: false, list: false, delete: false, verify: false };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--username':
      case '-u':
        result.username = args[++i] || '';
        break;
      case '--password':
      case '-p':
        result.password = args[++i] || '';
        break;
      case '--reset':
      case '-r':
        result.reset = true;
        break;
      case '--list':
      case '-l':
        result.list = true;
        break;
      case '--delete':
      case '-d':
        result.delete = true;
        break;
      case '--verify':
      case '-v':
        result.verify = true;
        break;
      case '--help':
      case '-h':
        console.log(`
管理员账号管理脚本

用法:
  node scripts/create-admin.mjs                                    # 交互模式
  node scripts/create-admin.mjs -u admin -p yourpass               # 创建管理员
  node scripts/create-admin.mjs --reset -u admin -p newpass        # 重置密码
  node scripts/create-admin.mjs --list                             # 列出所有管理员
  node scripts/create-admin.mjs --delete -u admin                  # 删除管理员
  node scripts/create-admin.mjs --verify -u admin -p yourpass      # 验证密码

选项:
  -u, --username   用户名
  -p, --password   密码
  -r, --reset      重置密码
  -l, --list       列出所有管理员
  -d, --delete     删除管理员
  -v, --verify     验证密码是否正确
  -h, --help       显示帮助
`);
        process.exit(0);
    }
  }
  return result;
}

// --- Main ---

async function main() {
  const args = parseArgs();
  const db = openDb();

  try {
    if (args.list) {
      listAdmins(db);
    } else if (args.delete) {
      deleteAdmin(db, args.username);
    } else if (args.verify) {
      await verifyPassword(db, args.username, args.password);
    } else if (args.reset) {
      await resetPassword(db, args.username, args.password);
    } else if (args.username && args.password) {
      await createAdmin(db, args.username, args.password);
    } else {
      await interactiveMode(db);
    }
  } finally {
    db.close();
  }
}

main().catch(err => {
  console.error('❌ 错误:', err.message);
  process.exit(1);
});
