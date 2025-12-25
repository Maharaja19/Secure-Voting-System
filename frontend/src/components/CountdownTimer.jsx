import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Clock } from 'lucide-react';
import styles from '../styles/Election.module.css';

const CountdownTimer = ({ targetDate, onComplete, label = "Time Remaining" }) => {
    const [timeLeft, setTimeLeft] = useState(null);
    const [isComplete, setIsComplete] = useState(false);

    useEffect(() => {
        const calculateTimeLeft = () => {
            const now = new Date();
            const target = new Date(targetDate);
            const difference = target - now;

            if (difference <= 0) {
                setIsComplete(true);
                if (onComplete) onComplete();
                return { days: 0, hours: 0, minutes: 0, seconds: 0 };
            }

            const days = Math.floor(difference / (1000 * 60 * 60 * 24));
            const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((difference % (1000 * 60)) / 1000);

            return { days, hours, minutes, seconds };
        };

        // Calculate initial time
        setTimeLeft(calculateTimeLeft());

        // Update every second
        const timer = setInterval(() => {
            const newTimeLeft = calculateTimeLeft();
            setTimeLeft(newTimeLeft);
            
            if (newTimeLeft.days === 0 && newTimeLeft.hours === 0 && 
                newTimeLeft.minutes === 0 && newTimeLeft.seconds === 0) {
                setIsComplete(true);
                if (onComplete) onComplete();
                clearInterval(timer);
            }
        }, 1000);

        return () => clearInterval(timer);
    }, [targetDate, onComplete]);

    if (isComplete || !timeLeft) {
        return (
            <div className={styles.countdownComplete}>
                <Clock size={16} />
                <span>{label}: Complete</span>
            </div>
        );
    }

    const { days, hours, minutes, seconds } = timeLeft;

    return (
        <div className={styles.countdownContainer}>
            <div className={styles.countdownLabel}>
                <Clock size={16} />
                <span>{label}</span>
            </div>
            <div className={styles.countdownValues}>
                {days > 0 && (
                    <div className={styles.countdownItem}>
                        <div className={styles.countdownNumber}>{days}</div>
                        <div className={styles.countdownUnit}>DAYS</div>
                    </div>
                )}
                <div className={styles.countdownItem}>
                    <div className={styles.countdownNumber}>{hours.toString().padStart(2, '0')}</div>
                    <div className={styles.countdownUnit}>HRS</div>
                </div>
                <div className={styles.countdownItem}>
                    <div className={styles.countdownNumber}>{minutes.toString().padStart(2, '0')}</div>
                    <div className={styles.countdownUnit}>MIN</div>
                </div>
                <div className={styles.countdownItem}>
                    <div className={styles.countdownNumber}>{seconds.toString().padStart(2, '0')}</div>
                    <div className={styles.countdownUnit}>SEC</div>
                </div>
            </div>
        </div>
    );
};

CountdownTimer.propTypes = {
    targetDate: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]).isRequired,
    onComplete: PropTypes.func,
    label: PropTypes.string
};

export default CountdownTimer;