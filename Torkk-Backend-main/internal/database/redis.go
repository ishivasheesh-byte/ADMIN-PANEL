package database

import (
	"bufio"
	"fmt"
	"net"
	"strconv"
	"strings"
	"sync"
	"time"

	"backend/internal/config"
)

// RedisClient provides lightweight, dependency-free Redis operations over TCP socket.
type RedisClient struct {
	addr     string
	password string
	mu       sync.Mutex
	conn     net.Conn
	reader   *bufio.Reader
}

// NewRedisClient creates a new Redis client connecting to addr.
func NewRedisClient(addr string, password string) *RedisClient {
	if addr == "" {
		addr = "127.0.0.1:6379"
	}
	if !strings.Contains(addr, ":") {
		addr = addr + ":6379"
	}
	return &RedisClient{
		addr:     addr,
		password: password,
	}
}

// InitRedis initializes and tests a Redis connection from config.
func InitRedis(cfg *config.Config) (*RedisClient, error) {
	client := NewRedisClient(cfg.RedisHost+":"+cfg.RedisPort, cfg.RedisPassword)
	if err := client.Ping(); err != nil {
		return client, fmt.Errorf("redis ping failed: %w", err)
	}
	return client, nil
}

func (c *RedisClient) getConn() (net.Conn, *bufio.Reader, error) {
	if c.conn != nil {
		return c.conn, c.reader, nil
	}
	conn, err := net.DialTimeout("tcp", c.addr, 2*time.Second)
	if err != nil {
		return nil, nil, err
	}
	c.conn = conn
	c.reader = bufio.NewReader(conn)

	if c.password != "" {
		cmd := fmt.Sprintf("*2\r\n$4\r\nAUTH\r\n$%d\r\n%s\r\n", len(c.password), c.password)
		if _, err := conn.Write([]byte(cmd)); err != nil {
			c.closeConn()
			return nil, nil, err
		}
		line, err := c.reader.ReadString('\n')
		if err != nil || !strings.HasPrefix(line, "+OK") {
			c.closeConn()
			return nil, nil, fmt.Errorf("redis auth failed: %s", line)
		}
	}

	return c.conn, c.reader, nil
}

func (c *RedisClient) closeConn() {
	if c.conn != nil {
		_ = c.conn.Close()
		c.conn = nil
		c.reader = nil
	}
}

// Close closes the underlying TCP connection.
func (c *RedisClient) Close() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.closeConn()
	return nil
}

// Ping checks if Redis is alive and responsive.
func (c *RedisClient) Ping() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	conn, reader, err := c.getConn()
	if err != nil {
		return err
	}

	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))
	if _, err := conn.Write([]byte("*1\r\n$4\r\nPING\r\n")); err != nil {
		c.closeConn()
		return err
	}

	line, err := reader.ReadString('\n')
	if err != nil {
		c.closeConn()
		return err
	}
	if !strings.HasPrefix(line, "+PONG") {
		return fmt.Errorf("unexpected ping response: %s", strings.TrimSpace(line))
	}
	return nil
}

// Set stores a key-value pair with optional TTL in seconds.
func (c *RedisClient) Set(key, value string, ttlSeconds int) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	conn, reader, err := c.getConn()
	if err != nil {
		return err
	}

	var cmd string
	if ttlSeconds > 0 {
		cmd = fmt.Sprintf("*5\r\n$3\r\nSET\r\n$%d\r\n%s\r\n$%d\r\n%s\r\n$2\r\nEX\r\n$%d\r\n%d\r\n",
			len(key), key, len(value), value, len(strconv.Itoa(ttlSeconds)), ttlSeconds)
	} else {
		cmd = fmt.Sprintf("*3\r\n$3\r\nSET\r\n$%d\r\n%s\r\n$%d\r\n%s\r\n",
			len(key), key, len(value), value)
	}

	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))
	if _, err := conn.Write([]byte(cmd)); err != nil {
		c.closeConn()
		return err
	}

	line, err := reader.ReadString('\n')
	if err != nil {
		c.closeConn()
		return err
	}
	if !strings.HasPrefix(line, "+OK") {
		return fmt.Errorf("redis set failed: %s", strings.TrimSpace(line))
	}
	return nil
}

// Get retrieves a string value by key. Returns empty string and nil error if not found.
func (c *RedisClient) Get(key string) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	conn, reader, err := c.getConn()
	if err != nil {
		return "", err
	}

	cmd := fmt.Sprintf("*2\r\n$3\r\nGET\r\n$%d\r\n%s\r\n", len(key), key)
	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))
	if _, err := conn.Write([]byte(cmd)); err != nil {
		c.closeConn()
		return "", err
	}

	prefix, err := reader.ReadByte()
	if err != nil {
		c.closeConn()
		return "", err
	}

	if prefix == '$' {
		lenStr, err := reader.ReadString('\n')
		if err != nil {
			c.closeConn()
			return "", err
		}
		length, err := strconv.Atoi(strings.TrimSpace(lenStr))
		if err != nil || length < 0 {
			return "", nil // Key not found ($-1)
		}

		buf := make([]byte, length+2) // value + \r\n
		var readTotal int
		for readTotal < length+2 {
			n, err := reader.Read(buf[readTotal:])
			if err != nil {
				c.closeConn()
				return "", err
			}
			readTotal += n
		}
		return string(buf[:length]), nil
	}

	return "", fmt.Errorf("unexpected redis get response prefix: %c", prefix)
}

// Del removes a key from Redis.
func (c *RedisClient) Del(key string) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	conn, reader, err := c.getConn()
	if err != nil {
		return err
	}

	cmd := fmt.Sprintf("*2\r\n$3\r\nDEL\r\n$%d\r\n%s\r\n", len(key), key)
	_ = conn.SetDeadline(time.Now().Add(2 * time.Second))
	if _, err := conn.Write([]byte(cmd)); err != nil {
		c.closeConn()
		return err
	}

	_, err = reader.ReadString('\n')
	if err != nil {
		c.closeConn()
		return err
	}
	return nil
}
