import { useState } from 'react';
import { Button, Space } from 'antd';
import './GettingStarted.css';

const guides = {
  platform: [
    { title: '选择厂区', text: '先在页面顶部选择要使用的厂区。手机上可通过左上角菜单打开各个页面。' },
    { title: '查看生产计划', text: '从菜单进入生产计划，选择计划后可查看工序和计件记录；有权限的用户可以登记计件。' },
    { title: '使用群填报入口', text: '从管理员分享的群链接进入，即可按页面提示填写小组产量。' },
  ],
  group: [
    { title: '选择日期和小组', text: '确认日期；如果有多个小组，请选择要填报的小组。匿名模式只能查看当天。' },
    { title: '填写产量', text: '找到员工，填写完成数量；当天不上班可勾选“今日不上班”。' },
    { title: '保存产量', text: '填写后点击页面底部的“保存今日产量”。如需帮助，可再次打开本引导。' },
  ],
};

interface GettingStartedProps {
  kind: keyof typeof guides;
  storageKey: string;
}

function wasDismissed(key: string) {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export default function GettingStarted({ kind, storageKey }: GettingStartedProps) {
  const [open, setOpen] = useState(() => !wasDismissed(storageKey));
  const [step, setStep] = useState(0);
  const steps = guides[kind];

  const dismiss = () => {
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // 本机存储不可用时仍允许关闭引导。
    }
    setOpen(false);
  };

  return (
    <div className="getting-started">
      {!open ? (
        <Button size="large" onClick={() => { setStep(0); setOpen(true); }}>查看新手引导</Button>
      ) : (
        <section className="getting-started-panel" aria-label="新手引导">
          <div aria-live="polite">
            <strong>新手引导（{step + 1}/{steps.length}）：{steps[step].title}</strong>
            <p>{steps[step].text}</p>
          </div>
          <Space wrap>
            <Button size="large" onClick={dismiss}>跳过引导</Button>
            {step > 0 && <Button size="large" onClick={() => setStep(step - 1)}>上一步</Button>}
            {step < steps.length - 1
              ? <Button type="primary" size="large" onClick={() => setStep(step + 1)}>下一步</Button>
              : <Button type="primary" size="large" onClick={dismiss}>完成引导</Button>}
          </Space>
        </section>
      )}
    </div>
  );
}
