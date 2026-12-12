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

$rounds = (int)($argv[1] ?? 150);
$layouts = [];
$danced = [];
echo "stage level     jobs        seconds (shortest, middle, longest)  suspects after each job   ms to make (slowest)\n";
foreach (Crowd::STAGES as $number => $stage) {
    foreach (Crowd::LEVELS as $name => $level) {
        $people = $level['people'] + $stage['more'];
        $seconds = [];
        $left = [];
        $jobCounts = [];
        $slowest = 0;
        for ($i = 0; $i < $rounds; $i++) {
            $t = microtime(true);
            $round = Crowd::round($name, $number);
            $slowest = max($slowest, (microtime(true) - $t) * 1000);
            $places = $round['places'];
            $layouts[$number][json_encode($places)] = true;
            check('all places are there', count($places) === count($stage['places']) + 1 && isset($places[$stage['exit']]));
            foreach ($places as $a => $spotA) {
                foreach ($places as $b => $spotB) {
                    check('places keep their distance', $a === $b || apart($spotA, $spotB) > 1);
                }
            }
            $suspects = range(0, $people - 1);
            $done = [];
            $before = null;
            $odd = [];
            $jobSteps = [];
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
                    check('no job during a surprise', !$step['e']);
                    if (($stage['surprise'] ?? '') === 'waltz') {
                        $danced[] = count(array_filter($step['p'], function ($spot, $id) use ($before) { return $spot !== $before[$id]; }, ARRAY_FILTER_USE_BOTH)) / $people;
                    }
                }
                $before = $step['p'];
                if ($step['e']) {
                    $jobSteps[] = $n;
                    $there = array_keys(array_filter($step['p'], function ($s) use ($places, $step) {
                        return apart($s, $places[$step['e']]) === 1;
                    }));
                    check('the spy is next to the job', in_array($round['spy'], $there, true));
                    check('no job twice', !in_array($step['e'], $done, true));
                    check('first job is marked', $done || $n === $round['first']);
                    $done[] = $step['e'];
                    if ($step['e'] !== $round['exit']) {
                        $suspects = array_intersect($suspects, $there);
                        $left[count($done)][] = count($suspects);
                    }
                }
            }
            if (isset($stage['surprise'])) {
                check('one surprise, as long as the level says', $odd && count($odd) === $level['surprise'] && end($odd) - $odd[0] + 1 === count($odd));
                check('time to look after every job and after the surprise', !array_filter($jobSteps, function ($n) use ($odd) { return $n > $odd[0] - 3 && $n < end($odd) + 3; }));
                check('the surprise comes after the first job', $odd && $odd[0] > $round['first']);
            } else {
                check('no surprise here', !$odd);
            }
            $jobs = count($done) - 1;
            $jobCounts[$jobs] = ($jobCounts[$jobs] ?? 0) + 1;
            check('right number of jobs', $jobs >= $stage['jobs'][0] && $jobs <= $stage['jobs'][1]);
            check('the exit is last', end($done) === $stage['exit'] && $round['steps'][$round['last']]['e'] === $stage['exit']);
            check('a perfect detective can win', count($suspects) <= 2);
            $seconds[] = $round['last'] * $level['beat'] / 1000;
        }
        sort($seconds);
        ksort($jobCounts);
        printf("%-5d %-9s %-11s %d, %d, %d %26s%-25s %d\n", $number, $name, implode(' ', array_map(function ($k, $v) { return "$k:$v"; }, array_keys($jobCounts), $jobCounts)),
            $seconds[0], $seconds[intdiv($rounds, 2)], end($seconds), '', implode(' ', array_map(function ($l) { return round(array_sum($l) / count($l), 1); }, $left)), $slowest);
    }
    check('layouts differ', count($layouts[$number]) > $rounds);
}
check('most people dance', array_sum($danced) / count($danced) > .7);
echo 'Dancing in a waltz: ', round(array_sum($danced) / count($danced) * 100), "% of the people\n";
echo $failed ? "$failed checks failed.\n" : "All checks passed.\n";
exit($failed ? 1 : 0);
