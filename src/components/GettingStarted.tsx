import { useState } from 'react';
import { Button, Space } from 'antd';
import { visibleSteps, type Guide } from '../guides/types';
import './GettingStarted.css';

interface GettingStartedProps {
  guide: Guide;
  storageKey: string;
  role?: string | null;
  canReview?: boolean;
}

function wasDismissed(key: string) {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export default function GettingStarted({ guide, storageKey, role = null, canReview = false }: GettingStartedProps) {
  const versionedKey = `${storageKey}-v${guide.version}`;
  const [open, setOpen] = useState(() => !wasDismissed(versionedKey));
  const [step, setStep] = useState(0);
  const steps = visibleSteps(guide, role, canReview);
  const currentStep = Math.min(step, steps.length - 1);

  const dismiss = () => {
    try {
      localStorage.setItem(versionedKey, '1');
    } catch {
      // 本机存储不可用时仍允许关闭引导。
    }
    setOpen(false);
  };

  return (
    <div className="getting-started">
      <Button size="large" onClick={() => { setStep(0); setOpen(true); }}>不会用？点这里，我教你</Button>
      {open && steps.length > 0 && (
        <section className="getting-started-panel" aria-label={`如何更好地操作『${guide.page}』页面`}>
          <div aria-live="polite">
            <strong>如何更好地操作『{guide.page}』页面</strong>
            <p>第 {currentStep + 1} 步 / 共 {steps.length} 步：{steps[currentStep].title}</p>
            <p>目的：{steps[currentStep].purpose}</p>
            <p>怎么做：{steps[currentStep].action}</p>
            <p>会看到：{steps[currentStep].result}</p>
            <p>点错了：{steps[currentStep].recovery}</p>
          </div>
          <Space wrap>
            <Button size="large" onClick={dismiss}>跳过引导</Button>
            {currentStep > 0 && <Button size="large" onClick={() => setStep(currentStep - 1)}>上一步</Button>}
            {currentStep < steps.length - 1
              ? <Button type="primary" size="large" onClick={() => setStep(currentStep + 1)}>下一步</Button>
              : <Button type="primary" size="large" onClick={dismiss}>完成引导</Button>}
          </Space>
        </section>
      )}
    </div>
  );
}
