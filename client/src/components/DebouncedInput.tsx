import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';

interface DebouncedInputProps {
  'aria-label'?: string;
  className?: string;
  id: string;
  type: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * A text input that reports its value 300 ms after the user stops typing, so the
 * backend gets one request per pause instead of one per keystroke.
 */
export function DebouncedInput({ value, onChange, ...inputProps }: DebouncedInputProps) {
  const [text, setText] = useState(value);

  // When the URL changes from outside (Back button, "Clear filters"), follow it.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }

  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(timer);
    // Only restart the timer when the typed text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <Input
      {...inputProps}
      value={text}
      maxLength={100}
      onChange={(event) => setText(event.target.value)}
    />
  );
}
