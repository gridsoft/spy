<?php
/**
 * Checks that every detective round the server makes is fair and possible.
 * Run:  php tests/crowd.php
 */
declare(strict_types=1);
require __DIR__ . '/../spy-site/app/Crowd.php';
require __DIR__ . '/../spy-site/app/Server.php';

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
/** Does this person fit everything that is known about the spy? */
function fits(array $look, array $clues): bool
{
    foreach ($clues as [$sign, $has]) {
        if (Crowd::has($look, $sign) !== $has) {
            return false;
        }
    }
    return true;
}

$rounds = (int)($argv[1] ?? 150);
$layouts = [];
$stirred = [];
$crowded = [];
echo "stage level     jobs              alarms: first, then every (slowest)   round (longest)   sure after job 1, 2, 3, with a perfect memory\n";
foreach (Crowd::STAGES as $number => $stage) {
    $surprise = $stage['surprise'] ?? '';
    foreach (Crowd::LEVELS as $name => $level) {
        $people = $level['people'] + $stage['more'];
        $seconds = $firsts = $gaps = $jobCounts = [];
        $sure = [0, 0, 0];
        $left = [];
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
                    if ($surprise === 'sale') {
                        $crowded[count($odd)][] = count(array_filter($step['p'], function ($spot) use ($places) { return apart($spot, $places['carpets']) <= 2; })) / $people;
                    }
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
                check('time to look after every alarm', $alarms[$k] - $alarms[$k - 1] >= 4);
                $gaps[] = ($alarms[$k] - $alarms[$k - 1]) * $level['beat'] / 1000;
            }
            if ($surprise) {
                check('one surprise, as long as the level says', $odd && count($odd) === $level['surprise'] && end($odd) - $odd[0] + 1 === count($odd));
                check('the surprise comes right after an alarm', $odd && in_array($odd[0] - 1, $alarms, true));
            } else {
                check('no surprise here', !$odd);
            }

            // A perfect detective remembers everybody and uses every clue.
            $suspects = $onlyMemory = range(0, $people - 1);
            $clues = [];
            foreach ($alarms as $n => $at) {
                $clue = $round['steps'][$at]['c'] ?? null;
                check('a new clue with each of the first three alarms', ($clue !== null) === ($n < 3 && $at !== $round['last']));
                if ($at === $round['last']) {
                    break;
                }
                if ($clue) {
                    check('never the same clue twice', !in_array($clue[0], array_column($clues, 0), true));
                    $clues[] = $clue;
                }
                check('the clues are true', fits($round['looks'][$round['spy']], $clues));
                $onlyMemory = array_intersect($onlyMemory, $round['there'][$n]);
                $suspects = array_filter($onlyMemory, function ($id) use ($round, $clues) { return fits($round['looks'][$id], $clues); });
                if ($n < 3) {
                    $sure[$n] += (int)(count($suspects) === 1);
                }
                $left[$n][] = count($suspects);
            }
            foreach ($round['steps'] as $n => $step) {
                check('no clue without an alarm', empty($step['c']) || $step['e']);
                check('a lie only comes with a clue, as one of three', !isset($step['l']) || (!empty($step['c']) && in_array($step['l'], [1, 2, 3], true)));
            }
            check('a perfect memory is enough, also without clues', count($onlyMemory) <= Crowd::SUSPECTS);
            $seconds[] = $round['last'] * $level['beat'] / 1000;
            $firsts[] = $round['first'] * $level['beat'] / 1000;
        }
        sort($seconds);
        sort($firsts);
        sort($gaps);
        ksort($jobCounts);
        printf("%-5d %-9s %-17s %4.1f s, %4.1f s (%4.1f s) %15d s (%d s) %12s\n", $number, $name, implode(' ', array_map(function ($k, $v) { return "$k:$v"; }, array_keys($jobCounts), $jobCounts)),
            $firsts[intdiv($rounds, 2)], $gaps[intdiv(count($gaps), 2)], end($gaps), $seconds[intdiv($rounds, 2)], end($seconds), implode(' ', array_map(function ($n) use ($rounds) { return round($n / $rounds * 100) . '%'; }, $sure)));
        check('the first alarm leaves something to find out', array_sum($left[0]) / count($left[0]) > 2);
        check('not too much waiting', $gaps[intdiv(count($gaps), 2)] < 15);
    }
    check('layouts differ', count($layouts[$number]) > $rounds);
}
foreach (['waltz' => .7, 'bikes' => .7, 'backwards' => .2, 'sale' => .3] as $kind => $least) {
    $part = array_sum($stirred[$kind]) / count($stirred[$kind]);
    check("the $kind surprise moves people", $part > $least);
    printf("%s: %d%% of the people move at every step\n", $kind, $part * 100);
}
$gathered = array_map(function ($parts) { return array_sum($parts) / count($parts); }, $crowded);
check('the sale brings people to the carpets', $gathered[3] > .62 && $gathered[3] > $gathered[0] + .05);
printf("sale: %d%% of the people are near the carpets after one step, %d%% after four\n", $gathered[0] * 100, $gathered[3] * 100);
// The mission of the day: every city comes before one comes again
for ($day = 20800; $day < 20812; $day++) {
    $days[] = array_map(['Server', 'dailyStage'], range($day, $day + count(Crowd::STAGES) - 1));
}
check('no city twice in a row of days', array_sum(array_map(function ($row) { return count(array_unique($row)); }, $days)) === 12 * count(Crowd::STAGES));
// The mission of the day: every player gets the same round in other clothes
$spies = [];
for ($i = 0; $i < 400; $i++) {
    $stage = $i % count(Crowd::STAGES) + 1;
    $size = Crowd::STAGES[$stage];
    $round = Crowd::round('normal', $stage) + ['stage' => $stage];
    $other = Crowd::disguise($round);
    $spies[$other['spy'] === $round['spy'] ? 'same' : 'moved'] = true;
    $near = function (array $plan, array $step): array { // who is next to which place, as signs and not as numbers
        $all = [];
        foreach ($plan['places'] as $id => $spot) {
            $there = [];
            foreach ($step['p'] as $who => $at) {
                if (apart($at, $spot) === 1) {
                    $there[] = implode(',', [(int)($who === $plan['spy']), (int)($plan['looks'][$who][1] > 1), $plan['looks'][$who][5], $plan['looks'][$who][6]]);
                }
            }
            sort($there);
            $all[$id] = $there;
        }
        ksort($all);
        return $all;
    };
    $known = [];
    foreach ($round['steps'] as $n => $step) {
        $mine = $other['steps'][$n];
        check('the same people are next to the same places', $near($round, $step) === $near($other, $mine));
        check('the same alarms and clues', [$step['e'], $step['c'] ?? null, $step['l'] ?? null] === [$mine['e'], $mine['c'] ?? null, $mine['l'] ?? null]);
        foreach ($mine['p'] as [$r, $c]) {
            check('everybody stays on the square', $r >= 0 && $c >= 0 && $r < $size['rows'] && $c < $size['cols']);
        }
    }
    check('the disguise does not tell who was near', !isset($other['there']));
    check('everybody looks different', count(array_unique(array_map('json_encode', $other['looks']))) === count($other['looks']));
}
check('the spy gets another number', isset($spies['moved']));
foreach ([[[], 0], [[100], 1], [[99], 1], [[98], 0 + 1], [[97], 0], [[100, 99, 98], 3], [[100, 98, 97], 3], [[100, 98, 96], 2], [[99, 98, 97, 96, 95, 94, 92, 91], 8], [[100, 99, 97, 96, 95, 94, 93, 91, 90], 7], [[100, 99, 97, 96, 95, 94, 93, 92, 90], 9]] as [$days, $count]) {
    $got = Server::streak($days, 100);
    check('days in a row: ' . implode(' ', $days) . " is $count and not $got", $got === $count);
}
echo $failed ? "$failed checks failed.\n" : "All checks passed.\n";
exit($failed ? 1 : 0);
