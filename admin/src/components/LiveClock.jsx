import React, { useEffect, useState } from 'react';
import { FaClock } from 'react-icons/fa';
import './LiveClock.css';

function formatNow() {
  const now = new Date();
  const time = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const dateWithWeekday = now.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const date = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  return { time, date, dateWithWeekday };
}

const LiveClock = ({
  className = '',
  variant = 'default',
  showIcon = true,
  showDate = true,
}) => {
  const [live, setLive] = useState(() => formatNow());

  useEffect(() => {
    const tick = () => setLive(formatNow());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div
      className={`live-eth-clock live-eth-clock--${variant} ${className}`.trim()}
      aria-live="polite"
      aria-label={`Current time ${live.time}, ${live.dateWithWeekday}`}
    >
      {showIcon && <FaClock className="live-eth-clock__icon" aria-hidden />}
      <div className="live-eth-clock__text">
        <span className="live-eth-clock__time">
          {live.time}
        </span>
        {showDate && (
          <span className="live-eth-clock__date">{live.dateWithWeekday}</span>
        )}
      </div>
    </div>
  );
};

export default LiveClock;
