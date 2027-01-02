const path = require('path');
const { Transform } = require('stream');
const gulp = require('gulp');
const uglify = require('gulp-uglify');
const cleanCSS = require('gulp-clean-css');
const concat = require('gulp-concat');
const replace = require('gulp-replace');
const header = require('gulp-header');
const sourcemaps = require('gulp-sourcemaps');
const MagicString = require('magic-string').default;
const applySourceMap = require('vinyl-sourcemaps-apply');
const zip = require('gulp-zip');
const del = require('del');
const minimist = require('minimist');
const pkg = require('./package.json');
const laytpl = require('./src/modules/laytpl.js');

// 基础配置
const config = {
  // 头部注释
  comment: `/** v${pkg.version} | ${pkg.license} Licensed */;`,

  // 全部模块
  modules:
    'layui.all,lay,i18n,laytpl,laypage,laydate,jquery,component,layer,util,dropdown,slider,colorpicker,tab,nav,breadcrumb,progress,collapse,element,upload,form,table,treeTable,tabs,tree,transfer,carousel,rate,flow,code',
  // CSP 编译期特性标识
  cspFlagPattern: /\b__CSP_BUILD__\b/g,
  // JS 压缩参数
  uglifyOptions: {
    compress: {
      reduce_vars: true,
      toplevel: 'vars'
    },
    output: {
      ascii_only: true // escape Unicode characters in strings and regexps
    },
    ie: true
  }
};

config.jsEntry = [
  './src/layui.js',
  ...config.modules.split(',').map((mod) => `./src/modules/${mod}.js`)
];

// 获取参数
const argv = minimist(process.argv.slice(2), {
  default: {
    vs: pkg.version
  }
});

const rlsFileName = `${pkg.name}-v${argv.vs}`; // 发行文件名
const rlsDest = `./release/zip/${rlsFileName}/${pkg.name}`; // 发行目标路径
const rlsDirname = path.dirname(rlsDest); // 发行目录名

// 复制目标路径
const copyDest = argv.dest
  ? path.join(argv.dest, argv.vs ? '/' + argv.vs : '')
  : rlsDest;

// 打包目标路径
const dest = './dist';

// js
const js = () => {
  let src = config.jsEntry;
  return gulp
    .src(src, { base: './src' })
    .pipe(sourcemaps.init())
    .pipe(replaceWithSourceMap(config.cspFlagPattern, 'false'))
    .pipe(concat('layui.js', { newLine: '' }))
    .pipe(uglify(config.uglifyOptions))
    .pipe(header(config.comment))
    .pipe(validateBundle('js'))
    .pipe(sourcemaps.write('.', { sourceRoot: '../src' }))
    .pipe(gulp.dest(dest));
};

// csp js
const csp = () => {
  let src = config.jsEntry;
  // 替换时生成中间映射，最终定位到原始 src 源码
  return gulp
    .src(src, { base: './src' })
    .pipe(sourcemaps.init())
    .pipe(precompileLaytplBlocks())
    .pipe(replaceWithSourceMap(config.cspFlagPattern, 'true'))
    .pipe(concat('layui.csp.js', { newLine: '' }))
    .pipe(uglify(config.uglifyOptions))
    .pipe(header(config.comment))
    .pipe(validateBundle('csp'))
    .pipe(sourcemaps.write('.', { sourceRoot: '../src' }))
    .pipe(gulp.dest(dest));
};

// css
const css = () => {
  let src = ['./src/css/**/{layui,*}.css'];
  return gulp
    .src(src)
    .pipe(sourcemaps.init())
    .pipe(
      cleanCSS({
        compatibility: 'ie8'
      })
    )
    .pipe(concat('layui.css', { newLine: '' }))
    .pipe(sourcemaps.write('.'))
    .pipe(gulp.dest(dest + '/css'));
};

// files
const files = () => {
  let src = ['./src/**/*.{eot,svg,ttf,woff,woff2,html,json,png,jpg,gif}'];
  return gulp.src(src).pipe(gulp.dest(dest));
};

// clean
const clean = () => {
  return del([dest]);
};

// 默认任务
exports.default = gulp.series(clean, gulp.parallel(js, csp, css, files));
exports.csp = csp;

// 复制 dist 目录到指定路径
exports.cp = gulp.series(
  () => del(copyDest),
  () => {
    const src = `${dest}/**/*`;

    // 复制 css js
    gulp
      .src(`${src}.{css,js}`)
      .pipe(replace(/\n\/(\*|\/)#[\s\S]+$/, '')) // 过滤 css,js 的 map 特定注释
      .pipe(gulp.dest(copyDest));

    // 复制其他文件
    return gulp
      .src([
        src,
        `!${src}.{css,js,map}` // 过滤 map 文件
      ])
      .pipe(replace(/\n\/(\*|\/)#[\s\S]+$/, '')) // 过滤 css,js 的 map 特定注释
      .pipe(gulp.dest(copyDest));
  }
);

// 发行
exports.release = gulp.series(
  () => del([rlsDirname]), // 清理发行目录
  () => {
    // 生成说明
    return gulp.src('./examples/introduce/**/*').pipe(gulp.dest(rlsDirname)); // 用于本地
  },
  exports.cp, // 复制 dist 目录文件
  () => {
    // 生成 ZIP 压缩包
    const base = path.dirname(rlsDirname);
    return gulp
      .src(rlsDirname + '/**/*', {
        base: base
      })
      .pipe(zip(`${rlsFileName}.zip`))
      .pipe(gulp.dest(base));
  }
);

/**
 * 显示 gulp tasks 命令行帮助
 * 由于 gulp-cli 依赖了 yargs，此处直接使用
 * @returns
 */
exports.helper = () => {
  let usage = '\nUsage: gulp [options] tasks\n';
  let parser = require('yargs').options({
    dest: {
      type: 'string',
      desc: '自定义输出路径'
    },
    vs: {
      type: 'boolean',
      desc: '生成一个带版本号的文件夹'
    }
  });
  console.log(usage);
  parser.showHelp(console.log);
  console.log(
    [
      '\nTasks:',
      '  default  默认任务',
      '  release  发行任务',
      '  cp       将 dist 目录复制一份到参数 --dest 指向的目录'
    ].join('\n'),
    '\n\nExamples:\n  gulp cp --dest ./v',
    '\n'
  );
  return gulp.src('./');
};

// 预编译 laytpl 模板
// 将标记块内的 laytpl 静态模板预编译为渲染函数，仅用于 CSP 构建。
// 标记 ID 必须与块内被赋值的模板变量同名，例如：
//   // laytpl-precompile:start TPL_MAIN modern
//   var TPL_MAIN = [...].join('\n');
//   // laytpl-precompile:end TPL_MAIN
function precompileLaytplBlock(match, indent, name, tagStyle, block) {
  tagStyle = tagStyle || 'legacy';
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) {
    throw new Error(`invalid laytpl precompile name: ${name}`);
  }
  if (!/^(legacy|modern)$/.test(tagStyle)) {
    throw new Error(`invalid laytpl precompile tagStyle: ${tagStyle}`);
  }

  // 构建期执行标记块，取得同名模板变量的字符串值；不会进入构建产物。
  const template = new Function(`${block}\nreturn ${name};`)();

  // 复用 laytpl 内部 builder 生成函数源码
  const renderer = laytpl
    .build(template, {
      open: '{{',
      close: '}}',
      tagStyle: tagStyle
    })
    .replace(/;\s*$/, '');

  // 预编译函数需要闭包绑定运行时 laytpl，供函数体内的 laytpl.escape 等内部变量使用。
  return [
    `${indent}// laytpl-precompile:start ${name}${tagStyle === 'legacy' ? '' : ' ' + tagStyle}`,
    `${indent}var ${name} = (function (laytpl) {`,
    `${indent}  return ${renderer};`,
    `${indent}})(laytpl);`,
    `${indent}// laytpl-precompile:end ${name}`
  ].join('\n');
}

/**
 * 替换源码并合成映射，未编辑字符保留原始行列位置。
 * 生成的替换内容映射到匹配起点，不伪造模板语句的逐行对应关系。
 */
function replaceWithSourceMap(pattern, replacement) {
  return new Transform({
    objectMode: true,
    transform(file, encoding, callback) {
      if (file.isNull()) {
        callback(null, file);
        return;
      }
      if (file.isStream()) {
        callback(new Error('source map replacement does not support streams'));
        return;
      }

      try {
        const source = file.contents.toString();
        const edited = new MagicString(source);
        let changed = false;
        source.replace(pattern, (...args) => {
          const match = args[0];
          const offset = args[args.length - 2];
          const content =
            typeof replacement === 'function'
              ? replacement(...args)
              : replacement;
          if (content !== match) {
            edited.overwrite(offset, offset + match.length, content);
            changed = true;
          }
          return match;
        });

        if (changed || !file.sourceMap || !file.sourceMap.mappings) {
          const filename = file.relative.replace(/\\/g, '/');
          const map = edited.generateMap({
            source: filename,
            includeContent: true,
            hires: true
          });
          // 单独设置 file，避免 source 的 modules 路径被折算掉
          map.file = filename;
          applySourceMap(file, map.toString());
        }
        if (changed) {
          file.contents = Buffer.from(edited.toString());
        }
        callback(null, file);
      } catch (err) {
        callback(err);
      }
    }
  });
}

function precompileLaytplBlocks() {
  // 正则分组说明：
  // 1. `(^[ \t]*)` 捕获起始标记缩进，确保结束标记位于同一缩进层级。
  // 2. `([A-Za-z_$][\w$]*)` 捕获模板变量名，并要求是合法 JS 标识符。
  // 3. `(legacy|modern)?` 捕获可选标签风格，未写时默认 legacy。
  // 4. `([\s\S]*?)` 非贪婪捕获标记块内容，支持跨行模板定义。
  // 5. `\1` / `\2` 要求结束标记缩进和变量名与起始标记一致，避免误配嵌套块。
  return replaceWithSourceMap(
    /(^[ \t]*)\/\/ laytpl-precompile:start ([A-Za-z_$][\w$]*)(?: (legacy|modern))?\n([\s\S]*?)\n\1\/\/ laytpl-precompile:end \2/gm,
    precompileLaytplBlock
  );
}

const bundleValidationRules = {
  js: [
    {
      name: 'compile flag removed',
      pattern: /\b__(?:LAYUI_CSP|CSP_BUILD)__\b/,
      expect: 'absent'
    }
  ],
  csp: [
    {
      name: 'compile flag removed',
      pattern: /\b__(?:LAYUI_CSP|CSP_BUILD)__\b/,
      expect: 'absent'
    },
    {
      name: 'dynamic Function constructor removed',
      pattern: /(^|[^\w$.])(?:new\s+)?Function\s*\(/,
      expect: 'absent'
    },
    {
      name: 'javascript URI removed',
      pattern: /javascript\s*:/i,
      expect: 'absent'
    }
  ]
};

/**
 * 简易版构建产物校验流
 * 该流应放在 concat/header 之后、sourcemaps.write 之前，确保校验的是最终 JS 产物内容
 * @param {'js' | 'csp'} type 构建产物类型
 * @returns {Transform}
 */
function validateBundle(type) {
  const rules = bundleValidationRules[type];
  if (!rules) {
    throw new Error(`unknown bundle validation type: ${type}`);
  }

  return new Transform({
    objectMode: true,
    transform(file, encoding, callback) {
      try {
        if (file.isNull()) {
          callback(null, file);
          return;
        }
        if (file.isStream()) {
          throw new Error('bundle validation does not support streams');
        }

        const filename = file.relative;
        const source = file.contents.toString();
        const errors = rules
          .filter((rule) => {
            const matched = rule.pattern.test(source);
            return rule.expect === 'present' ? !matched : matched;
          })
          .map((rule) =>
            rule.expect === 'present'
              ? `${rule.name}: required pattern missing`
              : `${rule.name}: forbidden pattern found`
          );

        if (errors.length) {
          throw new Error(
            [`${filename} failed ${type} bundle validation:`]
              .concat(errors.map((error) => `- ${error}`))
              .join('\n')
          );
        }
        callback(null, file);
      } catch (err) {
        this.emit('error', err);
        callback();
      }
    }
  });
}
