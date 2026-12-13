<?php
/**
 * Checks that every detective round the server makes is fair and possible.
 * Run:  php tests/crowd.php
 */
declare(strict_types=1);
require __DIR__ . '/../spy-site/app/Crowd.php';

$failed = 0;
function check(string $what, bool $ok): void
{
    global $failed;
    if (!$ok) {
        $failed++;
        echo "FAILED: $what\n";
    }
}
function apart(array $a, array $b): int
{
    return max(abs($a[0] - $b[0]), abs($a[1] - $b[1]));
}
/** Could this person be the spy, after everything that was said? The spy says the opposite of the truth. */
function possible(array $looks, int $id, array $said): bool
{
    foreach ($said as [$who, $sign, $had]) {
        if ($sign === null ? $who === $id : (Crowd::has($looks[$id], $sign) === $had) === ($who === $id)) {
            return false;
        }
    }
    return true;
}

$rounds = (int)($argv[1] ?? 150);
$layouts = [];
$stirred = [];
echo "stage level     jobs              alarms: first, then every (slowest)   round (longest)   sure after job 1, 2, 3, with a perfect memory\n";
foreach (Crowd::STAGES as $number => $stage) {
    $surprise = $stage['surprise'] ?? '';
    foreach (Crowd::LEVELS as $name => $level) {
        $people = $level['people'] + $stage['more'];
        $seconds = $firsts = $gaps = $jobCounts = [];
        $sure = [0, 0, 0];
        for ($i = 0; $i < $rounds; $i++) {
            $round = Crowd::round($name, $number);
            $places = $round['places'];
            $layouts[$number][json_encode($places)] = true;
            check('all places are there', count($places) === count($stage['places']) + 1 && isset($places[$stage['exit']]));
            foreach ($places as $a => $spotA) {
                foreach ($places as $b => $spotB) {
                    check('places keep their distance', $a === $b || apart($spotA, $spotB) > 1);
                }
            }
            check('everybody looks different', count(array_unique(array_map(function ($l) { return "$l[0] $l[1]"; }, $round['looks']))) === $people);
            $done = $odd = $alarms = [];
            $before = null;
            foreach ($round['steps'] as $n => $step) {
                check('everybody is there', count($step['p']) === $people);
                check('nobody shares a spot', count(array_unique(array_map('json_encode', $step['p']))) === $people);
                foreach ($step['p'] as $id => $spot) {
                    check('nobody stands on a place', !in_array($spot, $places, true));
                    check('inside the stage', $spot[0] >= 0 && $spot[1] >= 0 && $spot[0] < $stage['rows'] && $spot[1] < $stage['cols']);
                    check('nobody jumps', $before === null || apart($spot, $before[$id]) <= 1);
                }
                if (!empty($step['s'])) {
                    $odd[] = $n;
                    check('no alarm during a surprise', !$step['e']);
                    $stirred[$surprise][] = count(array_filter($step['p'], function ($spot, $id) use ($before) { return $spot !== $before[$id]; }, ARRAY_FILTER_USE_BOTH)) / $people;
                }
                $before = $step['p'];
                if ($step['e']) {
                    check('no job twice', !in_array($step['e'], $done, true));
                    $done[] = $step['e'];
                    $alarms[] = $n;
                    $job = $round['jobs'][count($done) - 1];
                    $isExit = $step['e'] === $round['exit'];
                    check('the alarm comes as late as the level says', $n - $job === ($isExit ? 0 : $level['late']));
                    $there = array_keys(array_filter($round['steps'][$job]['p'], function ($s) use ($places, $step) {
                        return apart($s, $places[$step['e']]) === 1;
                    }));
                    check('the spy is next to the job', in_array($round['spy'], $there, true));
                    check('the witnesses were there', $isExit || $there === $round['there'][count($done) - 1]);
                }
            }
            $jobs = count($done) - 1;
            $jobCounts[$jobs] = ($jobCounts[$jobs] ?? 0) + 1;
            check('right number of jobs', $jobs >= $stage['jobs'][0] && $jobs <= $stage['jobs'][1]);
            check('the exit is last', end($done) === $stage['exit'] && $round['steps'][$round['last']]['e'] === $stage['exit'] && $alarms[0] === $round['first']);
            for ($k = 1; $k < count($alarms); $k++) {
                check('time to ask after every alarm', $alarms[$k] - $alarms[$k - 1] >= 4);
                $gaps[] = ($alarms[$k] - $alarms[$k - 1]) * $level['beat'] / 1000;
            }
            if ($surprise) {
                check('one surprise, as long as the level says', $odd && count($odd) === $level['surprise'] && end($odd) - $odd[0] + 1 === count($odd));
                check('the surprise comes right after an alarm', $odd && in_array($odd[0] - 1, $alarms, true));
            } else {
                check('no surprise here', !$odd);
            }

            // A perfect detective remembers everybody and asks two of the suspects after every job.
            $suspects = range(0, $people - 1);
            $said = [];
            $onlyMemory = $suspects;
            $known = false;
            foreach ($round['there'] as $n => $there) {
                $onlyMemory = array_intersect($onlyMemory, $there);
                $suspects = array_values(array_intersect($suspects, $there));
                shuffle($suspects);
                foreach (array_slice($suspects, 0, Crowd::QUESTIONS) as $who) {
                    $answer = Crowd::answer($round, $n, $who);
                    $truth = Crowd::has($round['looks'][$round['spy']], $answer['saw']);
                    check('only the spy lies', ($answer['had'] === $truth) === ($who !== $round['spy']));
                    $said[] = [$who, $answer['saw'], $answer['had']];
                }
                foreach (array_diff(range(0, $people - 1), $there) as $who) {
                    check('who was not there saw nothing', Crowd::answer($round, $n, $who) === ['saw' => null]);
                }
                $suspects = array_filter($suspects, function ($id) use ($round, $said) { return possible($round['looks'], $id, $said); });
                check('the answers never rule out the spy', in_array($round['spy'], $suspects, true));
                $known = $known || count($suspects) === 1;
                if ($n < 3) {
                    $sure[$n] += (int)$known;
                }
            }
            check('a perfect memory is enough, also without questions', count($onlyMemory) <= Crowd::SUSPECTS);
            $seconds[] = $round['last'] * $level['beat'] / 1000;
            $firsts[] = $round['first'] * $level['beat'] / 1000;
        }
        sort($seconds);
        sort($firsts);
        sort($gaps);
        ksort($jobCounts);
        printf("%-5d %-9s %-17s %4.1f s, %4.1f s (%4.1f s) %15d s (%d s) %12s\n", $number, $name, implode(' ', array_map(function ($k, $v) { return "$k:$v"; }, array_keys($jobCounts), $jobCounts)),
            $firsts[intdiv($rounds, 2)], $gaps[intdiv(count($gaps), 2)], end($gaps), $seconds[intdiv($rounds, 2)], end($seconds), implode(' ', array_map(function ($n) use ($rounds) { return round($n / $rounds * 100) . '%'; }, $sure)));
        check('not too much waiting', $gaps[intdiv(count($gaps), 2)] < 15);
    }
    check('layouts differ', count($layouts[$number]) > $rounds);
}
foreach (['waltz' => .7, 'bikes' => .7, 'backwards' => .2] as $kind => $least) {
    $part = array_sum($stirred[$kind]) / count($stirred[$kind]);
    check("the $kind surprise moves people", $part > $least);
    printf("%s: %d%% of the people move at every step\n", $kind, $part * 100);
}
echo $failed ? "$failed checks failed.\n" : "All checks passed.\n";
exit($failed ? 1 : 0);
