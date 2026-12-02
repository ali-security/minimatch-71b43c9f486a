// escape() output must only ever match the literal string that was
// escaped, even when it starts with '!' or '#', or is combined with a
// brace group.
import t from 'tap'

// a literal backslash in a path is a separator on windows
const posix = { platform: 'linux' }
const win = { windowsPathsNoEscape: true }
const noWinEscape = { allowWindowsEscape: false }

// run on the native platform, and also as the other kind of platform
const platforms =
  process.platform === 'win32' ? ['', 'linux'] : ['', 'win32']
const envPlatform = process.env.__MINIMATCH_TESTING_PLATFORM__

for (const platform of platforms) {
  t.test(platform || `native (${process.platform})`, async t => {
    if (platform) process.env.__MINIMATCH_TESTING_PLATFORM__ = platform
    else delete process.env.__MINIMATCH_TESTING_PLATFORM__
    t.teardown(() => {
      if (envPlatform === undefined) {
        delete process.env.__MINIMATCH_TESTING_PLATFORM__
      } else process.env.__MINIMATCH_TESTING_PLATFORM__ = envPlatform
    })
    const { minimatch, escape, unescape, braceExpand } = await t.mockImport(
      '../dist/esm/index.js',
      {}
    )
    runTests(t, minimatch, escape, unescape, braceExpand)
  })
}

function runTests(t, minimatch, escape, unescape, braceExpand) {
  t.test('leading ! is not a negation', t => {
    for (const o of [posix, win]) {
      const p = escape('!secret.txt', o)
      t.equal(minimatch('!secret.txt', p, o), true, JSON.stringify([p, o]))
      t.equal(minimatch('passwd', p, o), false, JSON.stringify([p, o]))
      t.equal(minimatch('secret.txt', p, o), false, JSON.stringify([p, o]))
      t.equal(minimatch('x', p, o), false, JSON.stringify([p, o]))
      t.equal(unescape(p, o), '!secret.txt', JSON.stringify([p, o]))
    }
    // with extglobs disabled, the windows encoding fails closed
    const p = escape('!a', win)
    t.equal(minimatch('b', p, { ...win, noext: true }), false)
    t.equal(minimatch('a', p, { ...win, noext: true }), false)
    t.end()
  })

  t.test('leading # is not a comment', t => {
    for (const o of [posix, win]) {
      const p = escape('#notes.md', o)
      t.equal(minimatch('#notes.md', p, o), true, JSON.stringify([p, o]))
      t.equal(minimatch('notes.md', p, o), false, JSON.stringify([p, o]))
      t.equal(unescape(p, o), '#notes.md', JSON.stringify([p, o]))
    }
    t.end()
  })

  t.test('escaped backslash survives brace expansion', t => {
    const p = escape('x\\*') + '.{js,ts}'
    t.equal(minimatch('x\\*.js', p, posix), true)
    t.equal(minimatch('x\\*.ts', p, posix), true)
    t.equal(minimatch('x\\anything.js', p, posix), false)
    t.equal(minimatch('x\\.js', p, posix), false)

    // user-supplied brace group
    const p2 = escape('x\\*{,}')
    t.equal(minimatch('x\\anything', p2, posix), false)
    t.equal(minimatch('x\\*', p2, posix), true)

    // odd runs still escape the next character as before
    t.same(braceExpand('a\\{b,c}'), ['a{b,c}'])
    t.same(braceExpand('a\\\\{b,c}'), ['a\\\\b', 'a\\\\c'])
    t.equal(minimatch('a\\b', 'a\\\\{b,c}', posix), true)
    t.equal(minimatch('ab', 'a\\\\{b,c}', posix), false)
    t.end()
  })

  t.test('windowsPathsNoEscape class-escaped braces stay literal', t => {
    // in windowsPathsNoEscape mode, a literal brace is written as [{] or [}]
    for (const o of [win, noWinEscape]) {
      const p = 'x[{]a,b[}]'
      t.same(braceExpand(p, o), [p], JSON.stringify([p, o]))
      t.equal(minimatch('x{a,b}', p, o), true, JSON.stringify([p, o]))
      t.equal(minimatch('xa', p, o), false, JSON.stringify([p, o]))
      t.equal(minimatch('xb', p, o), false, JSON.stringify([p, o]))
      t.equal(minimatch('x]', p, o), false, JSON.stringify([p, o]))
      const p2 = p + '.{js,ts}'
      t.equal(minimatch('x{a,b}.js', p2, o), true, JSON.stringify([p2, o]))
      t.equal(minimatch('x{a,b}.ts', p2, o), true, JSON.stringify([p2, o]))
      t.equal(minimatch('xa.js', p2, o), false, JSON.stringify([p2, o]))
    }
    t.end()
  })

  t.test('private use characters do not defeat the fix', t => {
    let pua = ''
    for (let c = 0xe000; c <= 0xf8ff; c++) pua += String.fromCharCode(c)
    const p = escape('x\\*' + pua) + '.{js,ts}'
    t.equal(minimatch('x\\*' + pua + '.js', p, posix), true)
    t.equal(minimatch('x\\ZZZ' + pua + '.js', p, posix), false)
    const p4 = '[{]q,b[}]' + pua
    t.equal(minimatch('{q,b}' + pua, p4, win), true)
    t.equal(minimatch('b' + pua, p4, win), false)
    t.end()
  })
}
